// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";

/// @notice Isolated AUC balance reserved for game liquidity.
/// @dev No outbound payout logic is enabled until settlement exposure controls are implemented and tested.
contract AureonGameTreasury is AureonSegmentBase {
    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 0;
    }
}
