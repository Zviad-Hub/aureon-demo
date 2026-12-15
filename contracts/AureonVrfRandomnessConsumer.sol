// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {VRFConsumerBaseV2Plus} from "@chainlink/contracts/src/v0.8/vrf/VRFConsumerBaseV2Plus.sol";
import {VRFV2PlusClient} from "@chainlink/contracts/src/v0.8/vrf/libraries/VRFV2PlusClient.sol";

interface IAureonVrfRoundController {
    struct AdapterSnapshot {
        bytes32 gameId;
        uint32 gameVersion;
        address adapter;
        bytes32 adapterCodeHash;
        bytes32 rulesHash;
        bytes32 configurationHash;
    }

    struct Round {
        bytes32 playerRef;
        address playerWallet;
        uint256 stakeAmount;
        bytes32 protocolHash;
        AdapterSnapshot adapterSnapshot;
        uint256 maximumPlayerOutflow;
        uint256 payableAmount;
        uint8 status;
    }

    function getRound(bytes32 roundId) external view returns (Round memory);
    function finalizeRound(bytes32 roundId, bytes32 verifiedRandomness) external;
}

/// @notice Chainlink VRF v2.5 subscription consumer for AUREON game rounds.
/// @dev The coordinator verifies the VRF proof. This contract binds each verified word
///      to one stake-confirmed round and is intended to be the Controller's sole
///      randomness verifier. Not audited or production-ready.
contract AureonVrfRandomnessConsumer is VRFConsumerBaseV2Plus {
    uint8 private constant STAKE_CONFIRMED = 2;
    uint16 private constant MIN_CONFIRMATIONS = 3;
    uint16 private constant MAX_CONFIRMATIONS = 200;

    IAureonVrfRoundController public immutable controller;
    uint256 public immutable subscriptionId;
    bytes32 public immutable keyHash;
    uint16 public immutable requestConfirmations;
    uint32 public immutable callbackGasLimit;
    bool public immutable nativePayment;

    mapping(bytes32 => bool) public requesting;
    mapping(bytes32 => uint256) public requestIdForRound;
    mapping(uint256 => bytes32) public roundForRequestId;
    mapping(uint256 => bytes32) public commitmentForRequestId;
    mapping(uint256 => uint256) public randomWordForRequestId;
    mapping(uint256 => bool) public requestExists;
    mapping(uint256 => bool) public fulfilled;
    mapping(bytes32 => bool) public finalizing;
    mapping(bytes32 => bool) public finalized;

    error InvalidConfiguration();
    error InvalidRoundState(bytes32 roundId, uint8 actual);
    error RoundAlreadyRequested(bytes32 roundId);
    error RequestIdCollision(uint256 requestId);
    error RandomnessNotFulfilled(uint256 requestId);
    error AlreadyFinalized(bytes32 roundId);
    error RoundCommitmentChanged(bytes32 roundId);
    error InvalidRandomWordsLength(uint256 supplied);

    event RandomnessRequested(bytes32 indexed roundId, uint256 indexed requestId, bytes32 commitment);
    event RandomnessFulfilled(bytes32 indexed roundId, uint256 indexed requestId);
    event RandomnessFulfillmentIgnored(uint256 indexed requestId);
    event RoundFinalizedFromVrf(bytes32 indexed roundId, uint256 indexed requestId, bytes32 seed);

    constructor(
        address coordinator,
        address controllerAddress,
        uint256 subscriptionId_,
        bytes32 keyHash_,
        uint16 requestConfirmations_,
        uint32 callbackGasLimit_,
        bool nativePayment_
    ) VRFConsumerBaseV2Plus(coordinator) {
        if (
            coordinator.code.length == 0 ||
            controllerAddress.code.length == 0 ||
            subscriptionId_ == 0 ||
            keyHash_ == bytes32(0) ||
            requestConfirmations_ < MIN_CONFIRMATIONS ||
            requestConfirmations_ > MAX_CONFIRMATIONS ||
            callbackGasLimit_ == 0
        ) revert InvalidConfiguration();

        controller = IAureonVrfRoundController(controllerAddress);
        subscriptionId = subscriptionId_;
        keyHash = keyHash_;
        requestConfirmations = requestConfirmations_;
        callbackGasLimit = callbackGasLimit_;
        nativePayment = nativePayment_;
    }

    /// @notice Requests exactly one VRF word for a round whose stake is already confirmed.
    /// @dev Permissionless: callers cannot choose a seed, result, recipient, or payout.
    function requestRandomness(bytes32 roundId) external returns (uint256 requestId) {
        if (roundId == bytes32(0)) revert InvalidConfiguration();
        if (requestIdForRound[roundId] != 0 || requesting[roundId]) {
            revert RoundAlreadyRequested(roundId);
        }

        IAureonVrfRoundController.Round memory round = controller.getRound(roundId);
        if (round.status != STAKE_CONFIRMED) revert InvalidRoundState(roundId, round.status);
        bytes32 commitment = _roundCommitment(roundId, round);
        requesting[roundId] = true;

        requestId = s_vrfCoordinator.requestRandomWords(
            VRFV2PlusClient.RandomWordsRequest({
                keyHash: keyHash,
                subId: subscriptionId,
                requestConfirmations: requestConfirmations,
                callbackGasLimit: callbackGasLimit,
                numWords: 1,
                extraArgs: VRFV2PlusClient._argsToBytes(
                    VRFV2PlusClient.ExtraArgsV1({nativePayment: nativePayment})
                )
            })
        );

        if (requestId == 0 || requestExists[requestId]) revert RequestIdCollision(requestId);
        requestIdForRound[roundId] = requestId;
        roundForRequestId[requestId] = roundId;
        commitmentForRequestId[requestId] = commitment;
        requestExists[requestId] = true;
        requesting[roundId] = false;

        emit RandomnessRequested(roundId, requestId, commitment);
    }

    /// @dev Called only by VRFConsumerBaseV2Plus after the configured coordinator callback.
    ///      Keep this callback minimal: store the word and emit; never call external contracts.
    function fulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) internal override {
        if (!requestExists[requestId] || randomWords.length != 1 || fulfilled[requestId]) {
            emit RandomnessFulfillmentIgnored(requestId);
            return;
        }

        fulfilled[requestId] = true;
        randomWordForRequestId[requestId] = randomWords[0];
        emit RandomnessFulfilled(roundForRequestId[requestId], requestId);
    }

    /// @notice Anyone may finalize after fulfillment; the same stored word is always used.
    /// @dev A revert from Controller leaves this request fulfilled and retryable, without
    ///      permitting a replacement request or a caller-selected randomness value.
    function finalizeFromVrf(uint256 requestId) external {
        if (!requestExists[requestId]) revert InvalidConfiguration();
        if (!fulfilled[requestId]) revert RandomnessNotFulfilled(requestId);

        bytes32 roundId = roundForRequestId[requestId];
        if (finalized[roundId]) revert AlreadyFinalized(roundId);
        if (finalizing[roundId]) revert AlreadyFinalized(roundId);

        IAureonVrfRoundController.Round memory round = controller.getRound(roundId);
        if (round.status != STAKE_CONFIRMED) revert InvalidRoundState(roundId, round.status);
        if (_roundCommitment(roundId, round) != commitmentForRequestId[requestId]) {
            revert RoundCommitmentChanged(roundId);
        }

        bytes32 seed = keccak256(
            abi.encode(
                "AUREON_VRF_V2_5",
                block.chainid,
                address(this),
                requestId,
                roundId,
                commitmentForRequestId[requestId],
                randomWordForRequestId[requestId]
            )
        );
        if (seed == bytes32(0)) revert InvalidConfiguration();

        finalizing[roundId] = true;
        controller.finalizeRound(roundId, seed);
        finalized[roundId] = true;
        finalizing[roundId] = false;

        emit RoundFinalizedFromVrf(roundId, requestId, seed);
    }

    function _roundCommitment(
        bytes32 roundId,
        IAureonVrfRoundController.Round memory round
    ) private view returns (bytes32) {
        return keccak256(
            abi.encode(
                block.chainid,
                address(this),
                roundId,
                round.playerRef,
                round.playerWallet,
                round.stakeAmount,
                round.protocolHash,
                round.adapterSnapshot.gameId,
                round.adapterSnapshot.gameVersion,
                round.adapterSnapshot.adapter,
                round.adapterSnapshot.adapterCodeHash,
                round.adapterSnapshot.rulesHash,
                round.adapterSnapshot.configurationHash,
                round.maximumPlayerOutflow
            )
        );
    }
}
