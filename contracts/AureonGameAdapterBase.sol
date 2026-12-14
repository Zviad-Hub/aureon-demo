// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAureonGameAdapter} from "./interfaces/IAureonGameAdapter.sol";

/// @notice Reusable immutable metadata and canonical-config guard for every AUREON game adapter.
/// @dev Game adapters inherit this contract and implement only game-specific exposure and outcome
///      logic. This base never handles tokens, custody, player balances, randomness requests or payouts.
///      The registered configuration hash pins the exact canonical config bytes for this adapter version.
abstract contract AureonGameAdapterBase is IAureonGameAdapter {
    bytes32 public immutable override gameId;
    uint32 public immutable override gameVersion;
    bytes32 public immutable override rulesHash;
    bytes32 public immutable override configurationHash;

    error InvalidAdapterMetadata();

    constructor(
        bytes32 gameId_,
        uint32 gameVersion_,
        bytes32 rulesHash_,
        bytes32 configurationHash_
    ) {
        if (
            gameId_ == bytes32(0) ||
            gameVersion_ == 0 ||
            rulesHash_ == bytes32(0) ||
            configurationHash_ == bytes32(0)
        ) revert InvalidAdapterMetadata();

        gameId = gameId_;
        gameVersion = gameVersion_;
        rulesHash = rulesHash_;
        configurationHash = configurationHash_;
    }

    /// @inheritdoc IAureonGameAdapter
    function validateRoundConfig(bytes calldata config) external view virtual override returns (bool) {
        return _isCanonicalConfig(config);
    }

    /// @notice Internal helper for game-specific exposure and outcome implementations.
    function _isCanonicalConfig(bytes calldata config) internal view returns (bool) {
        return config.length != 0 && keccak256(config) == configurationHash;
    }

    /// @inheritdoc IAureonGameAdapter
    function maximumPlayerOutflow(
        uint256 stakeAmount,
        bytes calldata config
    ) external view virtual override returns (uint256);

    /// @inheritdoc IAureonGameAdapter
    function deriveOutcome(
        bytes32 roundId,
        bytes32 verifiedRandomness,
        bytes calldata frozenConfig
    ) external view virtual override returns (bytes32 resultDigest, uint256 exactPlayerPayable);
}
