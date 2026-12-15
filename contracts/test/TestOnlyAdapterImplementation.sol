// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAureonGameAdapter} from "../interfaces/IAureonGameAdapter.sol";

/// @dev TEST ONLY. Two implementations intentionally expose identical metadata but
///      different payable results, proving proxy runtime hashes do not pin logic.
contract TestOnlyAdapterImplementation is IAureonGameAdapter {
    bytes32 private immutable _gameId;
    uint32 private immutable _gameVersion;
    bytes32 private immutable _rulesHash;
    bytes32 private immutable _configurationHash;
    uint256 private immutable _payableAmount;

    constructor(
        bytes32 gameId_,
        uint32 gameVersion_,
        bytes32 rulesHash_,
        bytes32 configurationHash_,
        uint256 payableAmount_
    ) {
        _gameId = gameId_;
        _gameVersion = gameVersion_;
        _rulesHash = rulesHash_;
        _configurationHash = configurationHash_;
        _payableAmount = payableAmount_;
    }

    function gameId() external view returns (bytes32) { return _gameId; }
    function gameVersion() external view returns (uint32) { return _gameVersion; }
    function rulesHash() external view returns (bytes32) { return _rulesHash; }
    function configurationHash() external view returns (bytes32) { return _configurationHash; }
    function validateRoundConfig(bytes calldata) external pure returns (bool) { return true; }
    function maximumPlayerOutflow(uint256 stake, bytes calldata) external pure returns (uint256) {
        return stake * 2;
    }
    function deriveOutcome(bytes32, bytes32, bytes calldata)
        external
        view
        returns (bytes32 resultDigest, uint256 exactPlayerPayable)
    {
        return (bytes32(uint256(1)), _payableAmount);
    }
}
