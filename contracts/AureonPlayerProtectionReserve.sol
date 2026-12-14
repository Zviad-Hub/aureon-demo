// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Records only Vault-funded player liabilities and lets each bound wallet claim once.
/// @dev Claims are recorded only by the configured Vault inside its atomic settlement route.
///      This component is a foundation contract, not a production-audited payout system.
contract AureonPlayerProtectionReserve is AureonSegmentBase, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Claim {
        bytes32 playerRef;
        address boundWallet;
        bytes32 roundId;
        bytes32 rulesVersion;
        uint256 grossFunded;
        uint256 paid;
        bool claimed;
    }

    mapping(bytes32 => Claim) public claims;
    uint256 public totalFunded;
    uint256 public totalClaimed;
    uint256 public totalUnpaidLiability;

    error OnlyVault();
    error InvalidClaim();
    error DuplicateClaim();
    error InsufficientReserveBacking(uint256 balance, uint256 required);
    error UnknownClaim();
    error AlreadyClaimed();
    error WrongClaimant();
    error UnexpectedTokenDelta();

    event ClaimFunded(bytes32 indexed claimId, bytes32 indexed roundId, bytes32 indexed playerRef, address boundWallet, bytes32 rulesVersion, uint256 grossFunded);
    event PlayerClaimPaid(bytes32 indexed claimId, address indexed boundWallet, uint256 amount);

    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 1;
    }

    /// @notice Called only by the fixed Vault after it forwards the exact finalized amount.
    /// @dev Must be in the same transaction as Vault transfer and source-round obligation clearing.
    function recordFundedClaim(
        bytes32 claimId,
        bytes32 playerRef,
        address boundWallet,
        uint256 amount,
        bytes32 roundId,
        bytes32 rulesVersion
    ) external {
        if (!vaultConfigured || msg.sender != vault) revert OnlyVault();
        if (!tokenConfigured) revert NotConfigured();
        if (
            claimId == bytes32(0) || playerRef == bytes32(0) || boundWallet == address(0) ||
            amount == 0 || roundId == bytes32(0) || rulesVersion == bytes32(0)
        ) revert InvalidClaim();
        if (claims[claimId].grossFunded != 0) revert DuplicateClaim();

        uint256 required = totalUnpaidLiability + amount;
        uint256 balance = token.balanceOf(address(this));
        if (balance < required) revert InsufficientReserveBacking(balance, required);

        claims[claimId] = Claim({
            playerRef: playerRef,
            boundWallet: boundWallet,
            roundId: roundId,
            rulesVersion: rulesVersion,
            grossFunded: amount,
            paid: 0,
            claimed: false
        });
        totalFunded += amount;
        totalUnpaidLiability = required;
        emit ClaimFunded(claimId, roundId, playerRef, boundWallet, rulesVersion, amount);
    }

    /// @notice Pays the full funded gross liability to the wallet frozen in the claim.
    /// @dev No caller-supplied amount/recipient, partial claims, fee deduction or owner override.
    function claim(bytes32 claimId) external nonReentrant {
        Claim storage c = claims[claimId];
        if (c.grossFunded == 0) revert UnknownClaim();
        if (c.claimed) revert AlreadyClaimed();
        if (msg.sender != c.boundWallet) revert WrongClaimant();

        uint256 amount = c.grossFunded;
        uint256 reserveBefore = token.balanceOf(address(this));
        uint256 walletBefore = token.balanceOf(c.boundWallet);
        if (reserveBefore < totalUnpaidLiability) {
            revert InsufficientReserveBacking(reserveBefore, totalUnpaidLiability);
        }

        c.claimed = true;
        c.paid = amount;
        totalUnpaidLiability -= amount;
        totalClaimed += amount;

        token.safeTransfer(c.boundWallet, amount);

        uint256 reserveAfter = token.balanceOf(address(this));
        uint256 walletAfter = token.balanceOf(c.boundWallet);
        if (
            reserveBefore - reserveAfter != amount ||
            walletAfter - walletBefore != amount
        ) revert UnexpectedTokenDelta();

        emit PlayerClaimPaid(claimId, c.boundWallet, amount);
    }
}
