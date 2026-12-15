// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IAureonGameAdapter} from "../interfaces/IAureonGameAdapter.sol";

/// @dev Test fixture only. Never deploy this mutable adapter.
contract MockAureonGameAdapter is IAureonGameAdapter {
    bytes32 private _gameId;
    uint32 private _gameVersion;
    bytes32 private _rulesHash;
    bytes32 private _configurationHash;
    uint256 private _payableAmount;

    constructor(bytes32 id, uint32 version, bytes32 rules, bytes32 config) {
        _gameId = id;
        _gameVersion = version;
        _rulesHash = rules;
        _configurationHash = config;
    }

    function setRulesHash(bytes32 value) external { _rulesHash = value; }
    function setPayableAmount(uint256 value) external { _payableAmount = value; }
    function gameId() external view returns (bytes32) { return _gameId; }
    function gameVersion() external view returns (uint32) { return _gameVersion; }
    function rulesHash() external view returns (bytes32) { return _rulesHash; }
    function configurationHash() external view returns (bytes32) { return _configurationHash; }
    function validateRoundConfig(bytes calldata) external pure returns (bool) { return true; }
    function maximumPlayerOutflow(uint256 stake, bytes calldata) external pure returns (uint256) { return stake * 2; }
    function deriveOutcome(bytes32, bytes32, bytes calldata) external view returns (bytes32, uint256) {
        return (bytes32(uint256(1)), _payableAmount);
    }
}
