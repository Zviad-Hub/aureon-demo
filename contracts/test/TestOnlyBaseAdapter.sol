// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonGameAdapterBase} from "../AureonGameAdapterBase.sol";

/// @dev Test-only implementation proving a game needs to supply only exposure and outcome logic.
contract TestOnlyBaseAdapter is AureonGameAdapterBase {
    uint256 public immutable multiplier;

    constructor(
        bytes32 gameId_,
        uint32 version_,
        bytes32 rulesHash_,
        bytes32 configurationHash_,
        uint256 multiplier_
    ) AureonGameAdapterBase(gameId_, version_, rulesHash_, configurationHash_) {
        multiplier = multiplier_;
    }

    function maximumPlayerOutflow(
        uint256 stakeAmount,
        bytes calldata config
    ) external view override returns (uint256) {
        if (!this.validateRoundConfig(config)) return 0;
        return stakeAmount * multiplier;
    }

    function deriveOutcome(
        bytes32 roundId,
        bytes32 verifiedRandomness,
        bytes calldata frozenConfig
    ) external view override returns (bytes32 resultDigest, uint256 exactPlayerPayable) {
        if (!this.validateRoundConfig(frozenConfig)) revert InvalidAdapterMetadata();
        resultDigest = keccak256(abi.encode(roundId, verifiedRandomness, frozenConfig));
        exactPlayerPayable = uint256(verifiedRandomness) % (multiplier + 1);
    }
}
