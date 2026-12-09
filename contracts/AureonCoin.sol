// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// TEMPLATE ONLY. Not deployed, not audited, and not yet approved for production.
// Requires OpenZeppelin Contracts v5.x.
// Deliberately has no owner, mint, tax, blacklist, pause, or upgrade function.

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";

contract AureonCoin is ERC20, ERC20Capped {
    error InitialSupplyExceedsCap();

    constructor(
        uint256 initialSupply,
        uint256 maximumSupply
    )
        ERC20("Aureon Coin", "AUC")
        ERC20Capped(maximumSupply)
    {
        if (initialSupply > maximumSupply) revert InitialSupplyExceedsCap();
        _mint(msg.sender, initialSupply);
    }

    function _update(
        address from,
        address to,
        uint256 value
    ) internal override(ERC20, ERC20Capped) {
        super._update(from, to, value);
    }
}
