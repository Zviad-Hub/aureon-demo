// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";

/// @notice Isolated AUC company allocation balance.
/// @dev No outbound withdrawal function exists until company accounting and timelock policy are implemented.
contract AureonCompanyTreasury is AureonSegmentBase {
    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 3;
    }
}
