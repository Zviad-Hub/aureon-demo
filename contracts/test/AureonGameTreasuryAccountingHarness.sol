// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonGameTreasuryAccounting} from "../libraries/AureonGameTreasuryAccounting.sol";

/// @dev Test-only adapter exposing pure accounting arithmetic to the Hardhat suite.
/// Never deploy this harness or treat it as a production treasury.
contract AureonGameTreasuryAccountingHarness {
    function availableBalance(
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) external pure returns (uint256) {
        return AureonGameTreasuryAccounting.availableBalance(
            gameBalance, openExposure, outstandingObligations, operatingBuffer, pendingReallocation
        );
    }

    function availableBalanceWithPrincipal(
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 principalLiability,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) external pure returns (uint256) {
        return AureonGameTreasuryAccounting.availableBalanceWithPrincipal(
            gameBalance, openExposure, outstandingObligations, principalLiability, operatingBuffer, pendingReallocation
        );
    }

    function validateExposure(
        uint256 maximumPlayerOutflow,
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) external pure {
        AureonGameTreasuryAccounting.validateExposure(
            maximumPlayerOutflow, gameBalance, openExposure, outstandingObligations, operatingBuffer, pendingReallocation
        );
    }

    function validateExposureWithPrincipal(
        uint256 maximumPlayerOutflow,
        uint256 gameBalance,
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 principalLiability,
        uint256 operatingBuffer,
        uint256 pendingReallocation
    ) external pure {
        AureonGameTreasuryAccounting.validateExposureWithPrincipal(
            maximumPlayerOutflow, gameBalance, openExposure, outstandingObligations, principalLiability,
            operatingBuffer, pendingReallocation
        );
    }

    function moveToObligation(
        uint256 openExposure,
        uint256 outstandingObligations,
        uint256 maximumPlayerOutflow,
        uint256 exactPayableAmount
    ) external pure returns (uint256, uint256) {
        return AureonGameTreasuryAccounting.moveToObligation(
            openExposure, outstandingObligations, maximumPlayerOutflow, exactPayableAmount
        );
    }
}
