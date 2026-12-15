// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IAureonTokenVaultBinding {
    function treasuryVault() external view returns (address);
}

interface IAureonSegmentVaultBinding {
    function expectedSegment() external view returns (uint8);
    function vault() external view returns (address);
    function token() external view returns (address);
    function vaultConfigured() external view returns (bool);
    function tokenConfigured() external view returns (bool);
}

interface IAureonStakeIngressController {
    function gameTreasury() external view returns (address);
    function stakeVault() external view returns (address);
    function getStakeTerms(bytes32 roundId)
        external
        view
        returns (bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status);
    function confirmStakeFromVault(bytes32 roundId, uint256 exactStakeAmount) external;
    function getSettlementTerms(bytes32 roundId)
        external
        view
        returns (
            bytes32 playerRef,
            address playerWallet,
            uint256 exactPayableAmount,
            bytes32 rulesVersion,
            uint8 status
        );
    function markSettlementFunded(bytes32 roundId, uint256 exactFundingAmount) external;
}

interface IAureonGamePrincipalRecorder {
    function recordStakePrincipal(bytes32 roundId) external;
    function stakeController() external view returns (address);
}

interface IAureonGamePayoutSource {
    function releaseFinalizedPayout(bytes32 roundId, uint256 exactAmount) external;
}

interface IAureonGameLossAllocator {
    function settleLosingPrincipal(bytes32 roundId)
        external
        returns (uint256 stakeAmount, uint256 gameFundAmount, uint256 companyAmount);
}

interface IAureonProtectionClaimRecorder {
    function recordFundedClaim(
        bytes32 claimId,
        bytes32 playerRef,
        address boundWallet,
        uint256 amount,
        bytes32 roundId,
        bytes32 rulesVersion
    ) external;
}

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

    struct SettlementTerms {
        bytes32 playerRef;
        address playerWallet;
        uint256 amount;
        bytes32 rulesVersion;
    }

    struct LossAllocation {
        address playerWallet;
        uint256 stakeAmount;
        uint256 gameFundAmount;
        uint256 companyAmount;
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
    bool public segmentBudgetsConfigured;
    IAureonStakeIngressController public stakeController;
    mapping(Segment => uint256) public segmentBudget;
    mapping(Segment => uint256) public segmentReleased;
    mapping(Segment => uint256) public segmentPending;

    error InvalidAddress();
    error InvalidRecipientContract();
    error DuplicateRecipient();
    error TokenAlreadyConfigured();
    error TokenNotConfigured();
    error InvalidTokenVault();
    error VaultPaused();
    error InvalidAmount();
    error EmergencyOnlyForGame();
    error EmergencyLimitExceeded();
    error InsufficientVaultBalance();
    error RequestNotFound();
    error RequestAlreadyFinal();
    error DelayNotElapsed();
    error RenounceDisabled();
    error SegmentBudgetsNotConfigured();
    error SegmentBudgetsAlreadyConfigured();
    error SegmentBudgetExceeded();
    error InvalidSegmentConfiguration();
    error StakeIngressAlreadyConfigured();
    error InvalidStakeIngressConfiguration();
    error StakeIngressPaused();
    error InvalidStakeTerms();
    error ExactAllowanceRequired(uint256 allowance, uint256 required);
    error UnexpectedStakeTokenDelta();
    error UnexpectedReleaseTokenDelta();
    error InvalidSettlementTerms();
    error SettlementNotConfigured();
    error UnexpectedSettlementTokenDelta();
    error InvalidLossAllocation();

    event TokenConfigured(address indexed token);
    event SegmentBudgetsConfigured(uint256 game, uint256 playerProtection, uint256 jackpot, uint256 company);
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
    event StakeIngressConfigured(address indexed controller);
    event PlayerStakeDeposited(bytes32 indexed roundId, address indexed playerWallet, uint256 amount);
    event PlayerSettlementFunded(
        bytes32 indexed roundId,
        bytes32 indexed claimId,
        address indexed playerWallet,
        uint256 amount,
        bytes32 rulesVersion
    );
    event LosingRoundAllocated(
        bytes32 indexed roundId,
        address indexed playerWallet,
        uint256 stakeAmount,
        uint256 gameFundAmount,
        uint256 companyAmount
    );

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

        bool tokenBoundToThisVault;
        try IAureonTokenVaultBinding(tokenAddress).treasuryVault() returns (address configuredVault) {
            tokenBoundToThisVault = configuredVault == address(this);
        } catch {
            revert InvalidTokenVault();
        }
        if (!tokenBoundToThisVault) revert InvalidTokenVault();

        token = IERC20(tokenAddress);
        tokenConfigured = true;
        emit TokenConfigured(tokenAddress);
    }

    /// @notice One-time hard allocation of the Vault reserve across the four isolated segments.
    /// @dev Any unallocated remainder stays locked in this Vault and cannot be released.
    function configureSegmentBudgets(uint256[4] calldata budgets) external onlyOwner {
        if (!tokenConfigured) revert TokenNotConfigured();
        if (segmentBudgetsConfigured) revert SegmentBudgetsAlreadyConfigured();

        // Fail closed until all four fixed destinations prove their identity and
        // reciprocal Vault/token wiring. Code presence alone is not sufficient.
        for (uint8 i = 0; i < 4; i++) {
            address recipient = segmentRecipient[Segment(i)];
            try IAureonSegmentVaultBinding(recipient).expectedSegment() returns (uint8 slot) {
                if (slot != i) revert InvalidSegmentConfiguration();
            } catch {
                revert InvalidSegmentConfiguration();
            }
            try IAureonSegmentVaultBinding(recipient).vault() returns (address configuredVault) {
                if (configuredVault != address(this)) revert InvalidSegmentConfiguration();
            } catch {
                revert InvalidSegmentConfiguration();
            }
            try IAureonSegmentVaultBinding(recipient).vaultConfigured() returns (bool configured) {
                if (!configured) revert InvalidSegmentConfiguration();
            } catch {
                revert InvalidSegmentConfiguration();
            }
            try IAureonSegmentVaultBinding(recipient).token() returns (address segmentToken) {
                if (segmentToken != address(token)) revert InvalidSegmentConfiguration();
            } catch {
                revert InvalidSegmentConfiguration();
            }
            try IAureonSegmentVaultBinding(recipient).tokenConfigured() returns (bool configured) {
                if (!configured) revert InvalidSegmentConfiguration();
            } catch {
                revert InvalidSegmentConfiguration();
            }
        }

        uint256 total;
        for (uint256 i = 0; i < budgets.length; i++) {
            total += budgets[i];
        }
        if (total > token.balanceOf(address(this))) revert InsufficientVaultBalance();

        segmentBudget[Segment.GAME] = budgets[0];
        segmentBudget[Segment.PLAYER_PROTECTION] = budgets[1];
        segmentBudget[Segment.JACKPOT] = budgets[2];
        segmentBudget[Segment.COMPANY] = budgets[3];
        segmentBudgetsConfigured = true;

        emit SegmentBudgetsConfigured(budgets[0], budgets[1], budgets[2], budgets[3]);
    }

    /// @notice One-time binding to the controller and Game Treasury used for player stake ingress.
    function configureStakeIngress(address controller) external onlyOwner {
        if (address(stakeController) != address(0)) revert StakeIngressAlreadyConfigured();
        if (!tokenConfigured || controller == address(0) || controller.code.length == 0) {
            revert InvalidStakeIngressConfiguration();
        }

        address game = segmentRecipient[Segment.GAME];
        try IAureonStakeIngressController(controller).gameTreasury() returns (address configuredGame) {
            if (configuredGame != game) revert InvalidStakeIngressConfiguration();
        } catch {
            revert InvalidStakeIngressConfiguration();
        }
        try IAureonStakeIngressController(controller).stakeVault() returns (address configuredVault) {
            if (configuredVault != address(this)) revert InvalidStakeIngressConfiguration();
        } catch {
            revert InvalidStakeIngressConfiguration();
        }
        try IAureonSegmentVaultBinding(game).vault() returns (address gameVault) {
            if (gameVault != address(this)) revert InvalidStakeIngressConfiguration();
        } catch {
            revert InvalidStakeIngressConfiguration();
        }
        try IAureonSegmentVaultBinding(game).token() returns (address gameToken) {
            if (gameToken != address(token)) revert InvalidStakeIngressConfiguration();
        } catch {
            revert InvalidStakeIngressConfiguration();
        }
        try IAureonGamePrincipalRecorder(game).stakeController() returns (address configuredController) {
            if (configuredController != controller) revert InvalidStakeIngressConfiguration();
        } catch {
            revert InvalidStakeIngressConfiguration();
        }

        stakeController = IAureonStakeIngressController(controller);
        emit StakeIngressConfigured(controller);
    }

    /// @notice Receives the exact player stake and forwards it to Game Treasury atomically.
    /// @dev Exact allowance, frozen player/amount, exact balance deltas and both ledgers are checked.
    function depositRoundStake(bytes32 roundId, uint256 exactAmount) external nonReentrant {
        if (paused) revert StakeIngressPaused();
        if (!tokenConfigured || address(stakeController) == address(0)) {
            revert InvalidStakeIngressConfiguration();
        }
        if (roundId == bytes32(0) || exactAmount == 0) revert InvalidAmount();

        (bytes32 playerRef, address playerWallet, uint256 recordedAmount, uint8 status) =
            stakeController.getStakeTerms(roundId);
        // Controller status OPEN is enum value 1.
        if (
            playerRef == bytes32(0) || playerWallet != msg.sender ||
            recordedAmount != exactAmount || status != 1
        ) revert InvalidStakeTerms();

        uint256 currentAllowance = token.allowance(msg.sender, address(this));
        if (currentAllowance != exactAmount) revert ExactAllowanceRequired(currentAllowance, exactAmount);

        address game = segmentRecipient[Segment.GAME];
        uint256 vaultBefore = token.balanceOf(address(this));
        uint256 gameBefore = token.balanceOf(game);

        token.safeTransferFrom(msg.sender, address(this), exactAmount);
        uint256 vaultAfterIngress = token.balanceOf(address(this));
        if (vaultAfterIngress < vaultBefore || vaultAfterIngress - vaultBefore != exactAmount) {
            revert UnexpectedStakeTokenDelta();
        }

        token.safeTransfer(game, exactAmount);
        uint256 vaultAfterForward = token.balanceOf(address(this));
        uint256 gameAfter = token.balanceOf(game);
        if (
            vaultAfterForward != vaultBefore ||
            gameAfter < gameBefore ||
            gameAfter - gameBefore != exactAmount
        ) revert UnexpectedStakeTokenDelta();

        IAureonGamePrincipalRecorder(game).recordStakePrincipal(roundId);
        stakeController.confirmStakeFromVault(roundId, exactAmount);

        emit PlayerStakeDeposited(roundId, msg.sender, exactAmount);
    }

    /// @notice Atomically transfers a finalized game payout into Player Protection and records its claim.
    /// @dev Anyone may trigger settlement; all terms, recipients and amounts come from fixed contracts.
    function fundPlayerSettlement(bytes32 roundId) external nonReentrant {
        if (paused) revert VaultPaused();
        if (
            !tokenConfigured || !segmentBudgetsConfigured ||
            address(stakeController) == address(0) || roundId == bytes32(0)
        ) revert SettlementNotConfigured();

        SettlementTerms memory terms;
        uint8 status;
        (
            terms.playerRef,
            terms.playerWallet,
            terms.amount,
            terms.rulesVersion,
            status
        ) = stakeController.getSettlementTerms(roundId);
        // Controller RESULT_FINALIZED is enum value 3.
        if (
            terms.playerRef == bytes32(0) || terms.playerWallet == address(0) ||
            terms.amount == 0 || terms.rulesVersion == bytes32(0) || status != 3
        ) revert InvalidSettlementTerms();

        address game = segmentRecipient[Segment.GAME];
        address protection = segmentRecipient[Segment.PLAYER_PROTECTION];
        if (game.code.length == 0 || protection.code.length == 0 || game == protection) {
            revert InvalidSettlementTerms();
        }

        bytes32 claimId = keccak256(abi.encode(address(this), roundId));
        _forwardFinalizedPayout(game, protection, roundId, terms.amount);
        IAureonProtectionClaimRecorder(protection).recordFundedClaim(
            claimId,
            terms.playerRef,
            terms.playerWallet,
            terms.amount,
            roundId,
            terms.rulesVersion
        );
        stakeController.markSettlementFunded(roundId, terms.amount);

        emit PlayerSettlementFunded(
            roundId, claimId, terms.playerWallet, terms.amount, terms.rulesVersion
        );
    }

    /// @notice Finalizes the approved 93/7 allocation for a zero-payable losing round.
    /// @dev Anyone may trigger it. The Game Treasury releases only 7% to this Vault;
    ///      this Vault forwards the exact amount to the fixed Company Treasury. All steps revert together.
    function allocateLosingRound(bytes32 roundId) external nonReentrant {
        if (
            !tokenConfigured || !segmentBudgetsConfigured ||
            address(stakeController) == address(0) || roundId == bytes32(0)
        ) revert InvalidLossAllocation();

        address playerWallet = _requireFinalizedLoss(roundId);
        _settleLosingRound(roundId, playerWallet);
    }

    function _requireFinalizedLoss(bytes32 roundId) internal view returns (address playerWallet) {
        SettlementTerms memory terms;
        uint8 status;
        (
            terms.playerRef,
            terms.playerWallet,
            terms.amount,
            terms.rulesVersion,
            status
        ) = stakeController.getSettlementTerms(roundId);
        // Controller LOSS_FINALIZED is enum value 4.
        if (
            terms.playerRef == bytes32(0) || terms.playerWallet == address(0) ||
            terms.amount != 0 || terms.rulesVersion == bytes32(0) || status != 4
        ) revert InvalidLossAllocation();
        return terms.playerWallet;
    }

    function _settleLosingRound(bytes32 roundId, address playerWallet) internal {
        address game = segmentRecipient[Segment.GAME];
        address company = segmentRecipient[Segment.COMPANY];
        if (game.code.length == 0 || company.code.length == 0 || game == company) {
            revert InvalidLossAllocation();
        }

        LossAllocation memory allocation;
        allocation.playerWallet = playerWallet;
        uint256 vaultBefore = token.balanceOf(address(this));
        (
            allocation.stakeAmount,
            allocation.gameFundAmount,
            allocation.companyAmount
        ) = IAureonGameLossAllocator(game).settleLosingPrincipal(roundId);

        if (
            allocation.stakeAmount == 0 ||
            allocation.gameFundAmount + allocation.companyAmount != allocation.stakeAmount ||
            allocation.companyAmount != (allocation.stakeAmount * 700) / 10_000
        ) revert InvalidLossAllocation();

        _forwardLossCompanyAmount(company, allocation.companyAmount, vaultBefore);
        emit LosingRoundAllocated(
            roundId,
            allocation.playerWallet,
            allocation.stakeAmount,
            allocation.gameFundAmount,
            allocation.companyAmount
        );
    }

    function _forwardLossCompanyAmount(address company, uint256 amount, uint256 vaultBefore) internal {
        uint256 vaultAfterIngress = token.balanceOf(address(this));
        if (
            vaultAfterIngress < vaultBefore ||
            vaultAfterIngress - vaultBefore != amount
        ) revert UnexpectedSettlementTokenDelta();

        uint256 companyBefore = token.balanceOf(company);
        if (amount != 0) token.safeTransfer(company, amount);
        uint256 vaultAfterForward = token.balanceOf(address(this));
        uint256 companyAfter = token.balanceOf(company);
        if (
            vaultAfterForward != vaultBefore ||
            companyAfter < companyBefore ||
            companyAfter - companyBefore != amount
        ) revert UnexpectedSettlementTokenDelta();
    }

    function _forwardFinalizedPayout(
        address game,
        address protection,
        bytes32 roundId,
        uint256 exactAmount
    ) internal {
        // Segment-to-segment transfers must pass through this fixed Vault.
        uint256 vaultBefore = token.balanceOf(address(this));
        IAureonGamePayoutSource(game).releaseFinalizedPayout(roundId, exactAmount);
        uint256 vaultAfterIngress = token.balanceOf(address(this));
        if (
            vaultAfterIngress < vaultBefore ||
            vaultAfterIngress - vaultBefore != exactAmount
        ) revert UnexpectedSettlementTokenDelta();

        uint256 protectionBefore = token.balanceOf(protection);
        token.safeTransfer(protection, exactAmount);
        uint256 vaultAfterForward = token.balanceOf(address(this));
        uint256 protectionAfter = token.balanceOf(protection);
        if (
            vaultAfterForward != vaultBefore ||
            protectionAfter < protectionBefore ||
            protectionAfter - protectionBefore != exactAmount
        ) revert UnexpectedSettlementTokenDelta();
    }

    /// @notice Remaining amount that may still be requested for a single segment.
    function segmentBudgetRemaining(Segment segment) external view returns (uint256) {
        return segmentBudget[segment] - segmentReleased[segment] - segmentPending[segment];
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
        if (!segmentBudgetsConfigured) revert SegmentBudgetsNotConfigured();
        if (amount == 0) revert InvalidAmount();
        uint256 segmentCommitted = segmentReleased[segment] + segmentPending[segment];
        if (segmentCommitted > segmentBudget[segment] || amount > segmentBudget[segment] - segmentCommitted) {
            revert SegmentBudgetExceeded();
        }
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
        segmentPending[segment] += amount;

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
        segmentPending[request.segment] -= request.amount;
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
        segmentPending[request.segment] -= request.amount;
        segmentReleased[request.segment] += request.amount;

        // Verify both sides of every segment release. This keeps the Vault's
        // accounting tied to the exact token movement, not merely SafeERC20 success.
        uint256 vaultBefore = token.balanceOf(address(this));
        uint256 recipientBefore = token.balanceOf(recipient);
        token.safeTransfer(recipient, request.amount);
        uint256 vaultAfter = token.balanceOf(address(this));
        uint256 recipientAfter = token.balanceOf(recipient);
        if (
            vaultAfter > vaultBefore ||
            vaultBefore - vaultAfter != request.amount ||
            recipientAfter < recipientBefore ||
            recipientAfter - recipientBefore != request.amount
        ) revert UnexpectedReleaseTokenDelta();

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
