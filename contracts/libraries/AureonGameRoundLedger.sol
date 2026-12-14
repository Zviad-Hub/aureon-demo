// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonGameTreasuryAccounting} from "./AureonGameTreasuryAccounting.sol";

/// @notice Storage-backed round lifecycle and aggregate exposure/obligation ledger.
/// @dev Internal library only. Production callers MUST enforce verifier/custody authorization,
/// proof finality, pause policy and atomic Player Protection funding around these transitions.
library AureonGameRoundLedger {
    enum Status { NONE, OPEN, STAKE_CONFIRMED, RESULT_FINALIZED, LOSS_FINALIZED, CANCELLED, SETTLEMENT_FUNDED, DISPUTED }

    struct AdapterSnapshot {
        bytes32 gameId;
        uint32 gameVersion;
        address adapter;
        bytes32 adapterCodeHash;
        bytes32 rulesHash;
        bytes32 configurationHash;
    }

    struct Round {
        bytes32 playerRef;
        address playerWallet;
        bytes32 protocolHash;
        AdapterSnapshot adapterSnapshot;
        uint256 maximumPlayerOutflow;
        uint256 payableAmount;
        Status status;
    }

    struct Ledger {
        mapping(bytes32 => Round) rounds;
        uint256 openExposure;
        uint256 outstandingObligations;
    }

    error InvalidRoundId();
    error DuplicateRound();
    error InvalidTerms();
    error InvalidRoundState(bytes32 roundId, Status actual, Status expected);
    error ZeroExposure();
    error ExposureUnavailable(uint256 requested, uint256 available);
    error PayableExceedsExposure(uint256 payableAmount, uint256 maximumExposure);
    error FundingAmountMismatch(uint256 supplied, uint256 recorded);

    event RoundOpened(
        bytes32 indexed roundId,
        bytes32 indexed playerRef,
        address indexed playerWallet,
        uint256 maximumPlayerOutflow,
        bytes32 protocolHash,
        bytes32 gameId,
        uint32 gameVersion,
        address adapter,
        bytes32 adapterCodeHash,
        bytes32 rulesHash,
        bytes32 configurationHash
    );
    event StakeConfirmed(bytes32 indexed roundId);
    event RoundFinalized(bytes32 indexed roundId, uint256 payableAmount, bool loss);
    event RoundCancelled(bytes32 indexed roundId);
    event SettlementFunded(bytes32 indexed roundId, uint256 amount);

    function availableBalance(
        Ledger storage self,
        uint256 gameBalance,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal view returns (uint256) {
        return AureonGameTreasuryAccounting.availableBalance(
            gameBalance, self.openExposure, self.outstandingObligations, operatingBuffer, pendingReallocation
        );
    }

    function open(
        Ledger storage self,
        bytes32 roundId,
        bytes32 playerRef,
        address playerWallet,
        bytes32 protocolHash,
        AdapterSnapshot memory snapshot,
        uint256 maximumPlayerOutflow,
        uint256 gameBalance,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal {
        if (roundId == bytes32(0)) revert InvalidRoundId();
        if (self.rounds[roundId].status != Status.NONE) revert DuplicateRound();
        if (
            playerRef == bytes32(0) || playerWallet == address(0) || protocolHash == bytes32(0) ||
            snapshot.gameId == bytes32(0) || snapshot.gameVersion == 0 || snapshot.adapter == address(0) ||
            snapshot.adapterCodeHash == bytes32(0) || snapshot.rulesHash == bytes32(0) ||
            snapshot.configurationHash == bytes32(0)
        ) revert InvalidTerms();
        if (maximumPlayerOutflow == 0) revert ZeroExposure();
        uint256 available = availableBalance(self, gameBalance, operatingBuffer, pendingReallocation);
        if (maximumPlayerOutflow > available) revert ExposureUnavailable(maximumPlayerOutflow, available);

        self.rounds[roundId] = Round({
            playerRef: playerRef,
            playerWallet: playerWallet,
            protocolHash: protocolHash,
            adapterSnapshot: snapshot,
            maximumPlayerOutflow: maximumPlayerOutflow,
            payableAmount: 0,
            status: Status.OPEN
        });
        self.openExposure += maximumPlayerOutflow;
        emit RoundOpened(
            roundId, playerRef, playerWallet, maximumPlayerOutflow, protocolHash,
            snapshot.gameId, snapshot.gameVersion, snapshot.adapter, snapshot.adapterCodeHash,
            snapshot.rulesHash, snapshot.configurationHash
        );
    }

    function confirmStake(Ledger storage self, bytes32 roundId) internal {
        Round storage r = _require(self, roundId, Status.OPEN);
        r.status = Status.STAKE_CONFIRMED;
        emit StakeConfirmed(roundId);
    }

    function finalize(
        Ledger storage self,
        bytes32 roundId,
        uint256 exactPayableAmount
    ) internal {
        Round storage r = _require(self, roundId, Status.STAKE_CONFIRMED);
        if (exactPayableAmount > r.maximumPlayerOutflow) {
            revert PayableExceedsExposure(exactPayableAmount, r.maximumPlayerOutflow);
        }
        self.openExposure -= r.maximumPlayerOutflow;
        self.outstandingObligations += exactPayableAmount;
        r.payableAmount = exactPayableAmount;
        bool loss = exactPayableAmount == 0;
        r.status = loss ? Status.LOSS_FINALIZED : Status.RESULT_FINALIZED;
        emit RoundFinalized(roundId, exactPayableAmount, loss);
    }

    function cancelUnstaked(Ledger storage self, bytes32 roundId) internal {
        Round storage r = _require(self, roundId, Status.OPEN);
        self.openExposure -= r.maximumPlayerOutflow;
        r.status = Status.CANCELLED;
        emit RoundCancelled(roundId);
    }

    /// @dev Call only inside the same transaction that creates the matching Player Protection liability.
    function markFunded(
        Ledger storage self,
        bytes32 roundId,
        uint256 exactFundingAmount
    ) internal {
        Round storage r = _require(self, roundId, Status.RESULT_FINALIZED);
        if (exactFundingAmount != r.payableAmount) {
            revert FundingAmountMismatch(exactFundingAmount, r.payableAmount);
        }
        self.outstandingObligations -= r.payableAmount;
        r.status = Status.SETTLEMENT_FUNDED;
        emit SettlementFunded(roundId, exactFundingAmount);
    }

    function getRound(Ledger storage self, bytes32 roundId) internal view returns (Round memory) {
        return self.rounds[roundId];
    }

    function _require(Ledger storage self, bytes32 roundId, Status expected) private view returns (Round storage r) {
        r = self.rounds[roundId];
        if (r.status != expected) revert InvalidRoundState(roundId, r.status, expected);
    }
}
