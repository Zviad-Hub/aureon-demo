// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";

/// @notice Isolated AUC balance reserved exclusively for confirmed player liabilities.
/// @dev No owner sweep or payout function exists in this foundation. Claim accounting must be added before use.
contract AureonPlayerProtectionReserve is AureonSegmentBase {
    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 1;
    }
}
