// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Pure arithmetic for the AUREON Game Treasury exposure ledger.
/// @dev Deliberately contains no roles, round lifecycle, verifier, token calls, or payout authority.
library AureonGameTreasuryAccounting {
    error ZeroExposure();
    error ExposureExceedsAvailable(uint256 requested, uint256 available);
    error ReservedExposureTooSmall(uint256 reserved, uint256 releasing);
    error PayableExceedsExposure(uint256 payableAmount, uint256 maximumExposure);

    /// @notice Returns spendable balance after every protected commitment.
    /// @dev Saturates at zero and avoids summing commitments, so the calculation cannot overflow.
    function availableBalance(
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal pure returns (uint256 remaining) {
        return _subtractCommitments(
            gameBalance, openExposure, outstandingObligations, 0, operatingBuffer, pendingReallocation
        );
    }

    /// @notice Principal-aware variant for architectures holding player stake principal in Game Treasury.
    /// @dev Principal is a separate protected liability and is never treated as free house liquidity.
    ///      Do not use this variant if the same principal is already excluded from gameBalance or escrowed elsewhere.
    function availableBalanceWithPrincipal(
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 principalLiability,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal pure returns (uint256 remaining) {
        return _subtractCommitments(
            gameBalance, openExposure, outstandingObligations, principalLiability, operatingBuffer, pendingReallocation
        );
    }

    function _subtractCommitments(
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 principalLiability,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) private pure returns (uint256 remaining) {
        remaining = gameBalance;
        if (openExposure >= remaining) return 0;
        remaining -= openExposure;
        if (outstandingObligations >= remaining) return 0;
        remaining -= outstandingObligations;
        if (principalLiability >= remaining) return 0;
        remaining -= principalLiability;
        if (operatingBuffer >= remaining) return 0;
        remaining -= operatingBuffer;
        if (pendingReallocation >= remaining) return 0;
        remaining -= pendingReallocation;
    }

    /// @notice Validates that a new round's maximum player outflow can be reserved.
    function validateExposure(
        uint256 maximumPlayerOutflow,
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal pure {
        _validateExposure(
            maximumPlayerOutflow,
            availableBalance(gameBalance, openExposure, outstandingObligations, operatingBuffer, pendingReallocation)
        );
    }

    /// @notice Principal-aware exposure validation for Game Treasury custody architectures.
    function validateExposureWithPrincipal(
        uint256 maximumPlayerOutflow,
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 principalLiability,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) internal pure {
        _validateExposure(
            maximumPlayerOutflow,
            availableBalanceWithPrincipal(
                gameBalance, openExposure, outstandingObligations, principalLiability, operatingBuffer, pendingReallocation
            )
        );
    }

    function _validateExposure(uint256 maximumPlayerOutflow, uint256 available) private pure {
        if (maximumPlayerOutflow == 0) revert ZeroExposure();
        if (maximumPlayerOutflow > available) {
            revert ExposureExceedsAvailable(maximumPlayerOutflow, available);
        }
    }

    /// @notice Moves one finalized round's reservation into its exact unpaid obligation.
    /// @dev Caller must independently enforce round state and proof finality.
    function moveToObligation(
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 maximumPlayerOutflow,
        uint256 exactPayableAmount
    ) internal pure returns (uint256 newOpenExposure, uint256 newOutstandingObligations) {
        if (maximumPlayerOutflow == 0) revert ZeroExposure();
        if (openExposure < maximumPlayerOutflow) {
            revert ReservedExposureTooSmall(openExposure, maximumPlayerOutflow);
        }
        if (exactPayableAmount > maximumPlayerOutflow) {
            revert PayableExceedsExposure(exactPayableAmount, maximumPlayerOutflow);
        }
        newOpenExposure = openExposure - maximumPlayerOutflow;
        newOutstandingObligations = outstandingObligations + exactPayableAmount;
    }
}
