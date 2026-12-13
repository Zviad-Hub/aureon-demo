// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Fixed-supply AUREON token. No owner, mint, tax, pause or upgrade path.
/// @dev Deploy the Vault first, then pass its deployed contract address here. Intended for Sepolia testing first.
contract AureonToken is ERC20 {
    uint256 public constant PERSONAL_ALLOCATION = 100_000 ether;
    uint256 public constant TREASURY_ALLOCATION = 99_900_000 ether;
    uint256 public constant TOTAL_SUPPLY = 100_000_000 ether;

    error InvalidAddress();
    error AddressesMustDiffer();
    error InvalidTreasuryVault();

    constructor(address personalWallet, address treasuryVault)
        ERC20("AUREON", "AUC")
    {
        if (personalWallet == address(0) || treasuryVault == address(0)) {
            revert InvalidAddress();
        }
        if (personalWallet == treasuryVault) revert AddressesMustDiffer();
        // Prevent accidentally minting 99.9m AUC to an ordinary EOA.
        if (treasuryVault.code.length == 0) revert InvalidTreasuryVault();

        _mint(personalWallet, PERSONAL_ALLOCATION);
        _mint(treasuryVault, TREASURY_ALLOCATION);

        assert(totalSupply() == TOTAL_SUPPLY);
    }
}
