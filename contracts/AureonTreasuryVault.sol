// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Holds the AUREON reserve and releases it only to fixed segment contracts.
/// @dev Sepolia-stage draft. Destination contracts need their own audited liability and payout rules.
/// @dev Compilation and tests are required before any deployment; this contract is not production-ready.
contract AureonTreasuryVault is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant NORMAL_DELAY = 48 hours;
    uint256 public constant EMERGENCY_DELAY = 10 minutes;
    uint256 public constant MAX_EMERGENCY_AMOUNT = 1_000_000 ether;

    enum Segment {
        GAME,
        PLAYER_PROTECTION,
        JACKPOT,
        COMPANY
    }

    struct TransferRequest {
        Segment segment;
        uint256 amount;
        uint256 executeAfter;
        bool emergency;
        bool executed;
        bool cancelled;
    }

    IERC20 public token;
    bool public tokenConfigured;
    bool public paused;

    mapping(Segment => address) public segmentRecipient;
    mapping(uint256 => TransferRequest) public requests;
    uint256 public nextRequestId = 1;
    /// @notice AUC already committed to live requests; prevents pending requests from overbooking the Vault.
    uint256 public pendingReserved;

    error InvalidAddress();
    error InvalidRecipientContract();
    error DuplicateRecipient();
    error TokenAlreadyConfigured();
    error TokenNotConfigured();
    error VaultPaused();
    error InvalidAmount();
    error EmergencyOnlyForGame();
    error EmergencyLimitExceeded();
    error InsufficientVaultBalance();
    error RequestNotFound();
    error RequestAlreadyFinal();
    error DelayNotElapsed();
    error RenounceDisabled();

    event TokenConfigured(address indexed token);
    event TransferRequested(
        uint256 indexed requestId,
        Segment indexed segment,
        address indexed recipient,
        uint256 amount,
        bool emergency,
        uint256 executeAfter
    );
    event TransferExecuted(uint256 indexed requestId, Segment indexed segment, address indexed recipient, uint256 amount);
    event TransferCancelled(uint256 indexed requestId);
    event EmergencyPauseChanged(bool paused);

    constructor(
        address initialOwner,
        address gameTreasury,
        address playerProtection,
        address jackpotTreasury,
        address companyTreasury
    ) Ownable(initialOwner) {
        if (initialOwner == address(0)) revert InvalidAddress();

        address[4] memory recipients = [
            gameTreasury,
            playerProtection,
            jackpotTreasury,
            companyTreasury
        ];

        for (uint256 i = 0; i < recipients.length; i++) {
            if (recipients[i] == address(0)) revert InvalidAddress();
            if (recipients[i].code.length == 0) revert InvalidRecipientContract();
            for (uint256 j = i + 1; j < recipients.length; j++) {
                if (recipients[i] == recipients[j]) revert DuplicateRecipient();
            }
        }

        segmentRecipient[Segment.GAME] = gameTreasury;
        segmentRecipient[Segment.PLAYER_PROTECTION] = playerProtection;
        segmentRecipient[Segment.JACKPOT] = jackpotTreasury;
        segmentRecipient[Segment.COMPANY] = companyTreasury;
    }

    /// @notice One-time token wiring. The Vault is deployed before the token to avoid circular deployment.
    function configureToken(address tokenAddress) external onlyOwner {
        if (tokenConfigured) revert TokenAlreadyConfigured();
        if (tokenAddress == address(0) || tokenAddress.code.length == 0) revert InvalidAddress();

        token = IERC20(tokenAddress);
        tokenConfigured = true;
        emit TokenConfigured(tokenAddress);
    }

    /// @notice Creates a timelocked release request to one of the fixed segment contracts.
    /// @dev Emergency releases are restricted to Game Treasury and capped at 1,000,000 AUC.
    function requestTransfer(
        Segment segment,
        uint256 amount,
        bool emergency
    ) external onlyOwner returns (uint256 requestId) {
        if (paused) revert VaultPaused();
        if (!tokenConfigured) revert TokenNotConfigured();
        if (amount == 0) revert InvalidAmount();
        uint256 vaultBalance = token.balanceOf(address(this));
        if (vaultBalance < pendingReserved || vaultBalance - pendingReserved < amount) {
            revert InsufficientVaultBalance();
        }

        uint256 delay = NORMAL_DELAY;
        if (emergency) {
            if (segment != Segment.GAME) revert EmergencyOnlyForGame();
            if (amount > MAX_EMERGENCY_AMOUNT) revert EmergencyLimitExceeded();
            delay = EMERGENCY_DELAY;
        }

        requestId = nextRequestId++;
        uint256 executeAfter = block.timestamp + delay;

        pendingReserved += amount;

        requests[requestId] = TransferRequest({
            segment: segment,
            amount: amount,
            executeAfter: executeAfter,
            emergency: emergency,
            executed: false,
            cancelled: false
        });

        emit TransferRequested(
            requestId,
            segment,
            segmentRecipient[segment],
            amount,
            emergency,
            executeAfter
        );
    }

    /// @notice Cancels a request before execution; the admin UI can label this action Reject.
    function cancelRequest(uint256 requestId) external onlyOwner {
        TransferRequest storage request = requests[requestId];
        if (request.executeAfter == 0) revert RequestNotFound();
        if (request.executed || request.cancelled) revert RequestAlreadyFinal();

        request.cancelled = true;
        pendingReserved -= request.amount;
        emit TransferCancelled(requestId);
    }

    /// @notice Anyone may execute after the delay; funds can only go to the fixed segment contract.
    function executeRequest(uint256 requestId) external nonReentrant {
        if (paused) revert VaultPaused();
        if (!tokenConfigured) revert TokenNotConfigured();

        TransferRequest storage request = requests[requestId];
        if (request.executeAfter == 0) revert RequestNotFound();
        if (request.executed || request.cancelled) revert RequestAlreadyFinal();
        if (block.timestamp < request.executeAfter) revert DelayNotElapsed();

        address recipient = segmentRecipient[request.segment];
        request.executed = true;
        pendingReserved -= request.amount;
        token.safeTransfer(recipient, request.amount);

        emit TransferExecuted(requestId, request.segment, recipient, request.amount);
    }

    /// @notice Pauses this Vault's requests and executions; other system contracts need their own pause controls.
    function emergencyPause() external onlyOwner {
        paused = true;
        emit EmergencyPauseChanged(true);
    }

    function resumeAfterReview() external onlyOwner {
        paused = false;
        emit EmergencyPauseChanged(false);
    }

    /// @dev Two-step ownership transfer is supported; irreversible renunciation is disabled.
    function renounceOwnership() public override onlyOwner {
        revert RenounceDisabled();
    }
}
