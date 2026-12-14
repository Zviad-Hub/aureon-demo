// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev Test-only token with optional transfer fees for exact-delta regression tests. NEVER deploy.
contract MockAureonClaimToken is ERC20 {
    uint16 public feeBps;

    constructor() ERC20("Mock AUC", "mAUC") {}

    function mint(address to, uint256 amount) external { _mint(to, amount); }

    function setFeeBps(uint16 value) external {
        require(value <= 1_000, "fee too high");
        feeBps = value;
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && feeBps != 0) {
            uint256 fee = value * feeBps / 10_000;
            super._update(from, to, value - fee);
            if (fee != 0) super._update(from, address(0), fee);
        } else {
            super._update(from, to, value);
        }
    }
}
