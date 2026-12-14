// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAureonStakeConfirmationTarget {
    function confirmStakeFromVault(bytes32 roundId, uint256 exactStakeAmount) external;
}

/// @notice Test-only stand-in for the future atomic Vault ingress caller.
contract MockAureonStakeVaultCaller {
    function confirm(address controller, bytes32 roundId, uint256 exactStakeAmount) external {
        IAureonStakeConfirmationTarget(controller).confirmStakeFromVault(roundId, exactStakeAmount);
    }
}
