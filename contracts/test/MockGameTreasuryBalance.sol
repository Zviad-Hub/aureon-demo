// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Test-only balance source. NEVER deploy.
contract MockGameTreasuryBalance {
    uint256 public balance;
    constructor(uint256 initialBalance) { balance = initialBalance; }
    function setBalance(uint256 value) external { balance = value; }
    function availableGameLiquidity() external view returns (uint256) { return balance; }
}
