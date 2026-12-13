// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";

/// @notice Isolated, separately prefunded AUC jackpot balance.
/// @dev No payout function exists until verifiable game-result and admin-verification rules are integrated.
contract AureonJackpotTreasury is AureonSegmentBase {
    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 2;
    }
}
