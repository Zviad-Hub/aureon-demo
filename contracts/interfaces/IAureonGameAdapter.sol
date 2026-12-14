// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Deterministic, game-specific evaluation boundary consumed by the shared AUREON platform.
/// @dev Interface only. Implementations must be immutable, bounded in gas, deterministic and
///      must never custody funds, transfer AUC, create claims or select payout recipients.
interface IAureonGameAdapter {
    /// @notice Stable identifier for this game family.
    function gameId() external view returns (bytes32);

    /// @notice Immutable game rules/evaluator version.
    function gameVersion() external view returns (uint32);

    /// @notice Hash of the immutable game rules and paytable.
    function rulesHash() external view returns (bytes32);

    /// @notice Hash of the complete canonical configuration used for a round.
    function configurationHash() external view returns (bytes32);

    /// @notice Validate the canonical configuration before a round is opened.
    /// @dev The platform must independently pin the returned configuration hash in round terms.
    function validateRoundConfig(bytes calldata config) external view returns (bool);

    /// @notice Calculate the maximum possible player outflow for this exact stake/configuration.
    /// @dev Must be deterministic, integer-only and conservative: never understate a possible payout.
    function maximumPlayerOutflow(
        uint256 stakeAmount,
        bytes calldata config
    ) external view returns (uint256);

    /// @notice Derive the exact game result from verified randomness and frozen configuration.
    /// @dev Must not read mutable external state or make external calls. The platform enforces
    ///      exactPayable <= the exposure reserved before accepting the stake.
    function deriveOutcome(
        bytes32 roundId,
        bytes32 verifiedRandomness,
        bytes calldata frozenConfig
    ) external view returns (
        bytes32 resultDigest,
        uint256 exactPlayerPayable
    );
}
