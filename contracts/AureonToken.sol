// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IAureonVaultSegmentRecipients {
    function segmentRecipient(uint8 segment) external view returns (address);
}

/// @notice Fixed-supply AUREON token. No owner, mint, tax, pause or upgrade path.
/// @dev Deploy the Vault first, then pass its deployed contract address here. Intended for Sepolia testing first.
contract AureonToken is ERC20 {
    uint256 public constant PERSONAL_ALLOCATION = 100_000 ether;
    uint256 public constant TREASURY_ALLOCATION = 99_900_000 ether;
    uint256 public constant TOTAL_SUPPLY = 100_000_000 ether;

    address public immutable treasuryVault;
    mapping(address => bool) private _vaultSegmentRecipient;

    error InvalidAddress();
    error AddressesMustDiffer();
    error InvalidTreasuryVault();
    error InvalidSegmentRecipient();
    error DirectSegmentTransferDisabled();

    constructor(address personalWallet, address treasuryVaultAddress)
        ERC20("AUREON", "AUC")
    {
        if (personalWallet == address(0) || treasuryVaultAddress == address(0)) {
            revert InvalidAddress();
        }
        if (personalWallet == treasuryVaultAddress) revert AddressesMustDiffer();
        // Prevent accidentally minting 99.9m AUC to an ordinary EOA.
        if (treasuryVaultAddress.code.length == 0) revert InvalidTreasuryVault();

        treasuryVault = treasuryVaultAddress;

        // Read and freeze the four destinations from the already-deployed Vault.
        // This prevents accidental direct ERC-20 transfers from bypassing Vault delays/budgets.
        for (uint8 i = 0; i < 4; i++) {
            address recipient;
            try IAureonVaultSegmentRecipients(treasuryVaultAddress).segmentRecipient(i) returns (address configuredRecipient) {
                recipient = configuredRecipient;
            } catch {
                revert InvalidTreasuryVault();
            }

            if (
                recipient == address(0) ||
                recipient == treasuryVaultAddress ||
                recipient.code.length == 0 ||
                _vaultSegmentRecipient[recipient]
            ) {
                revert InvalidSegmentRecipient();
            }
            _vaultSegmentRecipient[recipient] = true;
        }

        _mint(personalWallet, PERSONAL_ALLOCATION);
        _mint(treasuryVaultAddress, TREASURY_ALLOCATION);

        assert(totalSupply() == TOTAL_SUPPLY);
    }

    function isVaultSegmentRecipient(address account) external view returns (bool) {
        return _vaultSegmentRecipient[account];
    }

    function _update(address from, address to, uint256 value) internal override {
        if (_vaultSegmentRecipient[to] && from != treasuryVault) {
            revert DirectSegmentTransferDisabled();
        }
        super._update(from, to, value);
    }
}
