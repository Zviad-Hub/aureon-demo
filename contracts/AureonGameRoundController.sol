// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {AureonGameAdapterRegistry} from "./AureonGameAdapterRegistry.sol";
import {IAureonGameAdapter} from "./interfaces/IAureonGameAdapter.sol";
import {AureonGameRoundLedger} from "./libraries/AureonGameRoundLedger.sol";

interface IAureonGameBalanceSource {
    function availableGameLiquidity() external view returns (uint256);
}

/// @notice Registry-resolving, exposure-reserving round controller scaffold.
/// @dev NOT production wagering infrastructure: custody and randomness roles are trusted
///      integration boundaries; no token transfer, stake escrow, proof verification, refund,
///      claim or payout is implemented here. Do not deploy for real-value play.
contract AureonGameRoundController is Ownable {
    using AureonGameRoundLedger for AureonGameRoundLedger.Ledger;

    struct OpenRoundParams {
        bytes32 roundId;
        bytes32 gameId;
        uint32 gameVersion;
        bytes32 playerRef;
        address playerWallet;
        bytes32 protocolHash;
        uint256 stakeAmount;
        bytes config;
    }

    AureonGameAdapterRegistry public immutable registry;
    IAureonGameBalanceSource public immutable gameTreasury;
    AureonGameRoundLedger.Ledger private ledger;

    mapping(address => bool) public operators;
    mapping(address => bool) public custodyVerifiers;
    mapping(address => bool) public randomnessVerifiers;
    mapping(bytes32 => bytes) private frozenConfigs;
    mapping(bytes32 => bytes32) public resultDigests;

    uint256 public operatingBuffer;
    uint256 public pendingReallocation;
    address public stakeVault;
    bool public paused;

    error InvalidDependency();
    error UnauthorizedOperator();
    error UnauthorizedCustodyVerifier();
    error UnauthorizedRandomnessVerifier();
    error InvalidConfiguration();
    error InvalidRandomness();
    error StakeVaultAlreadyConfigured();
    error UnauthorizedStakeVault();
    error StakeMustUseVault();
    error SystemPaused();

    event OperatorSet(address indexed account, bool enabled);
    event CustodyVerifierSet(address indexed account, bool enabled);
    event RandomnessVerifierSet(address indexed account, bool enabled);
    event RiskPolicySet(uint256 operatingBuffer, uint256 pendingReallocation);
    event StakeVaultConfigured(address indexed vault);
    event EmergencyPauseChanged(bool paused);
    event ControllerRoundOpened(bytes32 indexed roundId, bytes32 indexed gameId, uint32 indexed gameVersion, address adapter, uint256 stakeAmount, uint256 maximumPlayerOutflow);
    event ControllerRoundResult(bytes32 indexed roundId, bytes32 resultDigest, uint256 exactPlayerPayable);

    constructor(address initialOwner, address registryAddress, address gameTreasuryAddress) Ownable(initialOwner) {
        if (initialOwner == address(0) || registryAddress.code.length == 0 || gameTreasuryAddress.code.length == 0) {
            revert InvalidDependency();
        }
        registry = AureonGameAdapterRegistry(registryAddress);
        gameTreasury = IAureonGameBalanceSource(gameTreasuryAddress);
    }

    modifier onlyOperator() {
        if (!operators[msg.sender]) revert UnauthorizedOperator();
        _;
    }

    modifier onlyCustodyVerifier() {
        if (!custodyVerifiers[msg.sender]) revert UnauthorizedCustodyVerifier();
        _;
    }

    modifier onlyRandomnessVerifier() {
        if (!randomnessVerifiers[msg.sender]) revert UnauthorizedRandomnessVerifier();
        _;
    }

    function setOperator(address account, bool enabled) external onlyOwner {
        if (account == address(0)) revert InvalidDependency();
        operators[account] = enabled;
        emit OperatorSet(account, enabled);
    }

    function setCustodyVerifier(address account, bool enabled) external onlyOwner {
        if (account == address(0)) revert InvalidDependency();
        custodyVerifiers[account] = enabled;
        emit CustodyVerifierSet(account, enabled);
    }

    function setRandomnessVerifier(address account, bool enabled) external onlyOwner {
        if (account == address(0)) revert InvalidDependency();
        randomnessVerifiers[account] = enabled;
        emit RandomnessVerifierSet(account, enabled);
    }

    /// @notice One-time binding to the Vault that will atomically receive and forward player stakes.
    function configureStakeVault(address vault) external onlyOwner {
        if (stakeVault != address(0)) revert StakeVaultAlreadyConfigured();
        if (vault == address(0) || vault.code.length == 0) revert InvalidDependency();
        stakeVault = vault;
        emit StakeVaultConfigured(vault);
    }

    /// @notice Stops creation of new rounds while allowing already-staked rounds to resolve.
    /// @dev Does not block VRF fulfillment, round finalization, or already-earned player claims.
    function emergencyPause() external onlyOwner {
        paused = true;
        emit EmergencyPauseChanged(true);
    }

    /// @notice Resumes new round creation after incident review.
    function resumeAfterReview() external onlyOwner {
        paused = false;
        emit EmergencyPauseChanged(false);
    }

    function setRiskPolicy(uint256 buffer, uint256 pending) external onlyOwner {
        operatingBuffer = buffer;
        pendingReallocation = pending;
        emit RiskPolicySet(buffer, pending);
    }

    /// @notice Resolves the registered adapter, validates exact config and reserves worst-case outflow.
    function openRound(OpenRoundParams calldata p) external onlyOperator {
        if (paused) revert SystemPaused();
        AureonGameAdapterRegistry.VersionRecord memory record = registry.resolve(p.gameId, p.gameVersion);
        if (keccak256(p.config) != record.configurationHash) revert InvalidConfiguration();

        IAureonGameAdapter adapter = IAureonGameAdapter(record.adapter);
        if (!adapter.validateRoundConfig(p.config)) revert InvalidConfiguration();
        uint256 maximumOutflow = adapter.maximumPlayerOutflow(p.stakeAmount, p.config);
        if (maximumOutflow == 0) revert InvalidConfiguration();

        AureonGameRoundLedger.AdapterSnapshot memory snapshot = AureonGameRoundLedger.AdapterSnapshot({
            gameId: p.gameId,
            gameVersion: p.gameVersion,
            adapter: record.adapter,
            adapterCodeHash: record.adapterCodeHash,
            rulesHash: record.rulesHash,
            configurationHash: record.configurationHash
        });

        ledger.open(
            p.roundId,
            p.playerRef,
            p.playerWallet,
            p.stakeAmount,
            p.protocolHash,
            snapshot,
            maximumOutflow,
            gameTreasury.availableGameLiquidity(),
            operatingBuffer,
            pendingReallocation
        );
        frozenConfigs[p.roundId] = p.config;
        emit ControllerRoundOpened(p.roundId, p.gameId, p.gameVersion, record.adapter, p.stakeAmount, maximumOutflow);
    }

    /// @notice Legacy verifier-based confirmation is intentionally disabled.
    /// @dev Stake confirmation must be reached only through the atomic configured Vault route.
    function confirmStake(bytes32, uint256) external pure {
        revert StakeMustUseVault();
    }

    /// @notice Called only by the one-time configured Vault after exact token ingress and treasury principal receipt.
    /// @dev The Vault must call this in the same transaction as both token transfers and principal recording.
    function confirmStakeFromVault(bytes32 roundId, uint256 exactStakeAmount) external {
        if (msg.sender != stakeVault || stakeVault == address(0)) revert UnauthorizedStakeVault();
        ledger.confirmStake(roundId, exactStakeAmount);
    }

    /// @notice Returns the immutable player and stake terms the Vault must verify before accepting a deposit.
    function getStakeTerms(bytes32 roundId) external view returns (
        bytes32 playerRef,
        address playerWallet,
        uint256 stakeAmount,
        AureonGameRoundLedger.Status status
    ) {
        AureonGameRoundLedger.Round memory round = ledger.getRound(roundId);
        return (round.playerRef, round.playerWallet, round.stakeAmount, round.status);
    }

    /// @notice Read-only frozen settlement terms for the fixed Vault settlement route.
    /// @dev Exposes no mutation or authorization; consumers must still require RESULT_FINALIZED.
    function getSettlementTerms(bytes32 roundId) external view returns (
        bytes32 playerRef,
        address playerWallet,
        uint256 exactPayableAmount,
        bytes32 rulesVersion,
        AureonGameRoundLedger.Status status
    ) {
        AureonGameRoundLedger.Round memory round = ledger.getRound(roundId);
        return (
            round.playerRef,
            round.playerWallet,
            round.payableAmount,
            round.adapterSnapshot.rulesHash,
            round.status
        );
    }

    /// @notice Clears the frozen payout obligation only after the configured Vault funds Player Protection.
    /// @dev The Vault must call this in the same transaction as the exact token transfer and claim record.
    function markSettlementFunded(bytes32 roundId, uint256 exactFundingAmount) external {
        if (msg.sender != stakeVault || stakeVault == address(0)) revert UnauthorizedStakeVault();
        ledger.markFunded(roundId, exactFundingAmount);
    }

    /// @notice Uses the pinned adapter/config after the configured randomness verifier authorizes finality.
    /// @dev This contract does not verify VRF proofs itself; the verifier role is a trusted boundary.
    function finalizeRound(bytes32 roundId, bytes32 verifiedRandomness) external onlyRandomnessVerifier {
        if (verifiedRandomness == bytes32(0)) revert InvalidRandomness();
        AureonGameRoundLedger.Round memory round = ledger.getRound(roundId);
        AureonGameRoundLedger.AdapterSnapshot memory snapshot = round.adapterSnapshot;
        AureonGameAdapterRegistry.VersionRecord memory record = registry.resolve(snapshot.gameId, snapshot.gameVersion);
        if (
            record.adapter != snapshot.adapter ||
            record.adapterCodeHash != snapshot.adapterCodeHash ||
            record.rulesHash != snapshot.rulesHash ||
            record.configurationHash != snapshot.configurationHash
        ) revert InvalidConfiguration();

        (bytes32 digest, uint256 payableAmount) = IAureonGameAdapter(snapshot.adapter).deriveOutcome(
            roundId, verifiedRandomness, frozenConfigs[roundId]
        );
        if (digest == bytes32(0)) revert InvalidConfiguration();
        ledger.finalize(roundId, payableAmount);
        resultDigests[roundId] = digest;
        emit ControllerRoundResult(roundId, digest, payableAmount);
    }

    /// @notice Releases an unstaked reservation only after custody verifier confirms no stake was taken.
    function cancelUnstakedRound(bytes32 roundId) external onlyCustodyVerifier {
        ledger.cancelUnstaked(roundId);
        delete frozenConfigs[roundId];
    }

    function getRound(bytes32 roundId) external view returns (AureonGameRoundLedger.Round memory) {
        return ledger.getRound(roundId);
    }

    function getFrozenConfig(bytes32 roundId) external view returns (bytes memory) {
        return frozenConfigs[roundId];
    }

    function availableBalance() external view returns (uint256) {
        return ledger.availableBalance(gameTreasury.availableGameLiquidity(), operatingBuffer, pendingReallocation);
    }

    function totals() external view returns (uint256 exposure, uint256 obligations) {
        return (ledger.openExposure, ledger.outstandingObligations);
    }
}
