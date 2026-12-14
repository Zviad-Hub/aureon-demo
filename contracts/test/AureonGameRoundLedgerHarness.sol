// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonGameRoundLedger} from "../libraries/AureonGameRoundLedger.sol";

/// @dev Unrestricted test adapter. NEVER deploy; it intentionally has no production authorization.
contract AureonGameRoundLedgerHarness {
    using AureonGameRoundLedger for AureonGameRoundLedger.Ledger;
    AureonGameRoundLedger.Ledger private ledger;
    uint256 public gameBalance;
    uint256 public operatingBuffer;
    uint256 public pendingReallocation;

    function setFundingContext(uint256 balance, uint256 buffer, uint256 pending) external {
        gameBalance = balance; operatingBuffer = buffer; pendingReallocation = pending;
    }
    function availableBalance() external view returns (uint256) {
        return ledger.availableBalance(gameBalance, operatingBuffer, pendingReallocation);
    }
    function open(
        bytes32 id,
        bytes32 playerRef,
        address wallet,
        uint256 stakeAmount,
        bytes32 protocolHash,
        AureonGameRoundLedger.AdapterSnapshot calldata snapshot,
        uint256 maxOutflow
    ) external {
        ledger.open(id, playerRef, wallet, stakeAmount, protocolHash, snapshot, maxOutflow, gameBalance, operatingBuffer, pendingReallocation);
    }
    function confirmStake(bytes32 id, uint256 amount) external { ledger.confirmStake(id, amount); }
    function finalize(bytes32 id, uint256 payableAmount) external { ledger.finalize(id, payableAmount); }
    function cancelUnstaked(bytes32 id) external { ledger.cancelUnstaked(id); }
    function markFunded(bytes32 id, uint256 amount) external { ledger.markFunded(id, amount); }
    function getRound(bytes32 id) external view returns (AureonGameRoundLedger.Round memory) { return ledger.getRound(id); }
    function totals() external view returns (uint256 exposure, uint256 obligations) {
        return (ledger.openExposure, ledger.outstandingObligations);
    }
}
