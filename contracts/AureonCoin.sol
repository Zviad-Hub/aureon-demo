// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// AUREON AUC — capped token candidate.
// Not deployed or audited. Production ownership must be assigned to a vetted multisig.
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

contract AureonCoin is ERC20, ERC20Capped, Ownable2Step {
    uint256 public constant INITIAL_SUPPLY = 100_000 ether;
    uint256 public constant MAX_SUPPLY = 100_000_000 ether;

    constructor(address initialOwner, address treasury)
        ERC20("Aureon Coin", "AUC")
        ERC20Capped(MAX_SUPPLY)
        Ownable(initialOwner)
    {
        _mint(treasury, INITIAL_SUPPLY);
    }

    /// @notice Issue additional AUC under multisig ownership, never above MAX_SUPPLY.
    /// @dev The owner must be a vetted multisig before production deployment.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function _update(
        address from,
        address to,
        uint256 value
    ) internal override(ERC20, ERC20Capped) {
        super._update(from, to, value);
    }
}
