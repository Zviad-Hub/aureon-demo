// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IAureonStakeConfirmationTarget {
    function confirmStakeFromVault(bytes32 roundId, uint256 exactStakeAmount) external;
    function markSettlementFunded(bytes32 roundId, uint256 exactFundingAmount) external;
}

/// @notice Test-only stand-in for the future atomic Vault ingress caller.
contract MockAureonStakeVaultCaller {
    function confirm(address controller, bytes32 roundId, uint256 exactStakeAmount) external {
        IAureonStakeConfirmationTarget(controller).confirmStakeFromVault(roundId, exactStakeAmount);
    }

    function markFunded(address controller, bytes32 roundId, uint256 exactFundingAmount) external {
        IAureonStakeConfirmationTarget(controller).markSettlementFunded(roundId, exactFundingAmount);
    }
}
