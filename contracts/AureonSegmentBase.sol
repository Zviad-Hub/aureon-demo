// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

interface IAureonVaultSegmentLookup {
    function segmentRecipient(uint8 segment) external view returns (address);
    function token() external view returns (address);
    function tokenConfigured() external view returns (bool);
}

/// @notice Shared locked-fund foundation for isolated AUREON financial segments.
/// @dev This foundation deliberately has NO outbound token-transfer function.
///      Each segment needs its own reviewed release/claim logic before funds are usable.
abstract contract AureonSegmentBase is Ownable2Step {
    IERC20 public token;
    address public vault;
    bool public tokenConfigured;
    bool public vaultConfigured;

    error InvalidAddress();
    error InvalidContract();
    error AlreadyConfigured();
    error NotConfigured();
    error DirectReleaseDisabled();
    error InvalidVault();

    event TokenConfigured(address indexed tokenAddress);
    event VaultConfigured(address indexed vaultAddress);

    function expectedSegment() public pure virtual returns (uint8);

    constructor(address initialOwner) Ownable(initialOwner) {
        if (initialOwner == address(0)) revert InvalidAddress();
    }

    /// @notice One-time token wiring after fixed-supply token deployment.
    function configureToken(address tokenAddress) external onlyOwner {
        if (tokenConfigured) revert AlreadyConfigured();
        if (tokenAddress == address(0)) revert InvalidAddress();
        if (tokenAddress.code.length == 0) revert InvalidContract();
        if (vaultConfigured) _validateVaultToken(vault, tokenAddress);
        token = IERC20(tokenAddress);
        tokenConfigured = true;
        emit TokenConfigured(tokenAddress);
    }

    /// @notice One-time Vault wiring. Only the Vault can later fund this segment by ERC-20 transfer.
    function configureVault(address vaultAddress) external onlyOwner {
        if (vaultConfigured) revert AlreadyConfigured();
        if (vaultAddress == address(0)) revert InvalidAddress();
        if (vaultAddress.code.length == 0) revert InvalidContract();
        try IAureonVaultSegmentLookup(vaultAddress).segmentRecipient(expectedSegment()) returns (address recipient) {
            if (recipient != address(this)) revert InvalidVault();
        } catch {
            revert InvalidVault();
        }
        if (tokenConfigured) _validateVaultToken(vaultAddress, address(token));
        vault = vaultAddress;
        vaultConfigured = true;
        emit VaultConfigured(vaultAddress);
    }

    function _validateVaultToken(address vaultAddress, address tokenAddress) private view {
        try IAureonVaultSegmentLookup(vaultAddress).tokenConfigured() returns (bool configured) {
            if (!configured) revert InvalidVault();
        } catch {
            revert InvalidVault();
        }
        try IAureonVaultSegmentLookup(vaultAddress).token() returns (address vaultToken) {
            if (vaultToken != tokenAddress) revert InvalidVault();
        } catch {
            revert InvalidVault();
        }
    }

    /// @notice Explicitly documents that this foundation cannot transfer out segment funds.
    function releaseDisabled() external pure {
        revert DirectReleaseDisabled();
    }

    function segmentBalance() external view returns (uint256) {
        if (!tokenConfigured) revert NotConfigured();
        return token.balanceOf(address(this));
    }

    function renounceOwnership() public override onlyOwner {
        revert DirectReleaseDisabled();
    }
}
