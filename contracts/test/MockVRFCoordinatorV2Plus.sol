// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {VRFV2PlusClient} from "@chainlink/contracts/src/v0.8/vrf/libraries/VRFV2PlusClient.sol";

interface IMockVRFConsumerCallback {
    function rawFulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) external;
}

/// @notice Test-only coordinator. It does not generate or verify cryptographic proofs.
contract MockVRFCoordinatorV2Plus {
    uint256 public nextRequestId = 1;
    mapping(uint256 => address) public requestConsumer;
    mapping(uint256 => bytes32) public requestKeyHash;
    mapping(uint256 => uint256) public requestSubscription;
    mapping(uint256 => uint16) public requestConfirmations;
    mapping(uint256 => uint32) public requestCallbackGasLimit;
    mapping(uint256 => uint32) public requestNumWords;
    mapping(uint256 => bool) public requestNativePayment;

    event MockRandomnessRequested(uint256 indexed requestId, address indexed consumer);

    function requestRandomWords(
        VRFV2PlusClient.RandomWordsRequest calldata req
    ) external returns (uint256 requestId) {
        require(req.numWords == 1, "ONE_WORD_ONLY");
        requestId = nextRequestId++;
        requestConsumer[requestId] = msg.sender;
        requestKeyHash[requestId] = req.keyHash;
        requestSubscription[requestId] = req.subId;
        requestConfirmations[requestId] = req.requestConfirmations;
        requestCallbackGasLimit[requestId] = req.callbackGasLimit;
        requestNumWords[requestId] = req.numWords;
        requestNativePayment[requestId] = _nativePayment(req.extraArgs);
        emit MockRandomnessRequested(requestId, msg.sender);
    }

    function fulfill(address consumer, uint256 requestId, uint256 randomWord) external {
        uint256[] memory words = new uint256[](1);
        words[0] = randomWord;
        IMockVRFConsumerCallback(consumer).rawFulfillRandomWords(requestId, words);
    }

    function _nativePayment(bytes calldata extraArgs) private pure returns (bool value) {
        // ExtraArgsV1 is encoded as tag (4 bytes) followed by abi.encode(bool).
        require(extraArgs.length == 36, "INVALID_EXTRA_ARGS");
        bytes4 tag;
        assembly ("memory-safe") {
            tag := calldataload(extraArgs.offset)
        }
        require(tag == VRFV2PlusClient.EXTRA_ARGS_V1_TAG, "INVALID_EXTRA_ARGS_TAG");
        value = abi.decode(extraArgs[4:], (bool));
    }
}
