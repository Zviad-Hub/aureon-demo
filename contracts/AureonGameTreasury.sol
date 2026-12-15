// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface IAureonSettlementVaultLookup {
    function segmentRecipient(uint8 segment) external view returns (address);
}

interface IAureonStakeTermsController {
    function getStakeTerms(bytes32 roundId)
        external
        view
        returns (bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status);

    function gameTreasury() external view returns (address);
    function stakeVault() external view returns (address);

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
}

/// @notice Isolated per-round record of player principal received by the Game Treasury.
/// @dev Does not decide whether principal is consumed, returned or allocated after a normal game result.
contract AureonGameTreasury is AureonSegmentBase {
    using SafeERC20 for IERC20;
    enum PrincipalState {
        NONE,
        HELD,
        ALLOCATED,
        REFUNDABLE,
        REFUNDED,
        LOSS_ALLOCATED
    }

    struct Principal {
        bytes32 playerRef;
        address playerWallet;
        uint256 amount;
        PrincipalState state;
    }

    IAureonStakeTermsController public stakeController;
    mapping(bytes32 => Principal) public roundPrincipal;
    uint256 public totalHeldPrincipal;
    uint256 public totalAllocatedPrincipal;
    uint256 public totalRefundablePrincipal;
    uint256 public totalRefundedPrincipal;
    uint256 public totalGameFundLossAllocations;
    uint256 public totalCompanyLossAllocations;

    error StakeControllerAlreadyConfigured();
    error InvalidStakeController();
    error OnlyStakeVault();
    error InvalidRoundTerms();
    error PrincipalAlreadyRecorded();
    error InsufficientPrincipalBacking(uint256 balance, uint256 required);
    error InvalidSettlementTerms();
    error OnlyConfiguredVault();
    error InsufficientFreeLiquidity(uint256 available, uint256 required);
    error UnexpectedSettlementTokenDelta();
    error InvalidLossFinalization();
    error PrincipalAlreadyDisposed();

    event StakeControllerConfigured(address indexed controller);
    event LosingPrincipalAllocated(
        bytes32 indexed roundId,
        bytes32 indexed playerRef,
        uint256 stakeAmount,
        uint256 gameFundAmount,
        uint256 companyAmount
    );
    /// @notice Total principal liability that must remain backed by Game Treasury token balance.
    /// @dev Includes every non-refunded state, including future ALLOCATED and REFUNDABLE transitions.
    function protectedPrincipalLiability() public view returns (uint256) {
        return totalHeldPrincipal + totalAllocatedPrincipal + totalRefundablePrincipal;
    }

    /// @notice Game liquidity excluding principal still held, allocated or refundable to players.
    /// @dev Fails closed if the protected principal subledger is not fully backed.
    function availableGameLiquidity() external view returns (uint256) {
        if (!tokenConfigured) revert InvalidStakeController();
        uint256 protectedPrincipal = protectedPrincipalLiability();
        uint256 balance = token.balanceOf(address(this));
        if (balance < protectedPrincipal) revert InsufficientPrincipalBacking(balance, protectedPrincipal);
        return balance - protectedPrincipal;
    }

    event StakePrincipalRecorded(
        bytes32 indexed roundId,
        bytes32 indexed playerRef,
        address indexed playerWallet,
        uint256 amount
    );

    constructor(address initialOwner) AureonSegmentBase(initialOwner) {}

    function expectedSegment() public pure override returns (uint8) {
        return 0;
    }

    /// @notice One-time binding to the controller whose immutable round terms govern deposits.
    function configureStakeController(address controller) external onlyOwner {
        if (address(stakeController) != address(0)) revert StakeControllerAlreadyConfigured();
        if (!vaultConfigured || !tokenConfigured || controller == address(0) || controller.code.length == 0) {
            revert InvalidStakeController();
        }

        try IAureonStakeTermsController(controller).gameTreasury() returns (address treasuryAddress) {
            if (treasuryAddress != address(this)) revert InvalidStakeController();
        } catch {
            revert InvalidStakeController();
        }
        try IAureonStakeTermsController(controller).stakeVault() returns (address vaultAddress) {
            if (vaultAddress != vault) revert InvalidStakeController();
        } catch {
            revert InvalidStakeController();
        }

        stakeController = IAureonStakeTermsController(controller);
        emit StakeControllerConfigured(controller);
    }


    /// @notice Sends one finalized round's exact payable amount to the fixed Player Protection segment.
    /// @dev Only the configured Vault may call; principal remains fully protected and untouched.
    function releaseFinalizedPayout(bytes32 roundId, uint256 exactAmount) external {
        if (!vaultConfigured || msg.sender != vault) revert OnlyConfiguredVault();
        if (!tokenConfigured || address(stakeController) == address(0) || exactAmount == 0) {
            revert InvalidSettlementTerms();
        }

        (
            bytes32 playerRef,
            address playerWallet,
            uint256 frozenPayable,
            bytes32 rulesVersion,
            uint8 status
        ) = stakeController.getSettlementTerms(roundId);
        // Controller RESULT_FINALIZED is enum value 3.
        if (
            roundId == bytes32(0) || playerRef == bytes32(0) || playerWallet == address(0) ||
            rulesVersion == bytes32(0) || status != 3 || frozenPayable != exactAmount
        ) revert InvalidSettlementTerms();

        if (vault == address(this)) revert InvalidSettlementTerms();

        uint256 protectedPrincipal = protectedPrincipalLiability();
        uint256 treasuryBefore = token.balanceOf(address(this));
        if (treasuryBefore < protectedPrincipal) {
            revert InsufficientPrincipalBacking(treasuryBefore, protectedPrincipal);
        }
        uint256 freeLiquidity = treasuryBefore - protectedPrincipal;
        if (exactAmount > freeLiquidity) {
            revert InsufficientFreeLiquidity(freeLiquidity, exactAmount);
        }

        uint256 vaultBefore = token.balanceOf(vault);
        token.safeTransfer(vault, exactAmount);
        uint256 treasuryAfter = token.balanceOf(address(this));
        uint256 vaultAfter = token.balanceOf(vault);
        if (
            treasuryAfter > treasuryBefore || treasuryBefore - treasuryAfter != exactAmount ||
            vaultAfter < vaultBefore || vaultAfter - vaultBefore != exactAmount
        ) revert UnexpectedSettlementTokenDelta();
    }

    /// @notice Allocates a finalized losing stake: 93% remains as Game Treasury liquidity and 7% goes to the Vault for the fixed Company Treasury.
    /// @dev Only the configured Vault may call. The controller must report LOSS_FINALIZED (status 4),
    ///      the frozen principal must still be HELD, and all accounting/token movement is atomic.
    function settleLosingPrincipal(bytes32 roundId)
        external
        returns (uint256 stakeAmount, uint256 gameFundAmount, uint256 companyAmount)
    {
        if (!vaultConfigured || msg.sender != vault) revert OnlyConfiguredVault();
        if (!tokenConfigured || address(stakeController) == address(0) || roundId == bytes32(0)) {
            revert InvalidLossFinalization();
        }

        Principal storage principal = roundPrincipal[roundId];
        if (principal.state != PrincipalState.HELD) revert PrincipalAlreadyDisposed();

        (
            bytes32 playerRef,
            address playerWallet,
            uint256 payableAmount,
            bytes32 rulesVersion,
            uint8 status
        ) = stakeController.getSettlementTerms(roundId);

        // Controller LOSS_FINALIZED is enum value 4. A losing round has no player payable.
        if (
            playerRef != principal.playerRef || playerWallet != principal.playerWallet ||
            payableAmount != 0 || rulesVersion == bytes32(0) || status != 4
        ) revert InvalidLossFinalization();

        stakeAmount = principal.amount;
        uint256 protectedBefore = protectedPrincipalLiability();
        uint256 balanceBefore = token.balanceOf(address(this));
        if (balanceBefore < protectedBefore) {
            revert InsufficientPrincipalBacking(balanceBefore, protectedBefore);
        }

        // Integer arithmetic: company receives floor(7%); the exact remainder stays in Game Treasury.
        companyAmount = (stakeAmount * 700) / 10_000;
        gameFundAmount = stakeAmount - companyAmount;

        principal.state = PrincipalState.LOSS_ALLOCATED;
        totalHeldPrincipal -= stakeAmount;
        totalGameFundLossAllocations += gameFundAmount;
        totalCompanyLossAllocations += companyAmount;

        uint256 vaultBefore = token.balanceOf(vault);
        if (companyAmount != 0) {
            token.safeTransfer(vault, companyAmount);
            uint256 balanceAfter = token.balanceOf(address(this));
            uint256 vaultAfter = token.balanceOf(vault);
            if (
                balanceAfter > balanceBefore || balanceBefore - balanceAfter != companyAmount ||
                vaultAfter < vaultBefore || vaultAfter - vaultBefore != companyAmount
            ) revert UnexpectedSettlementTokenDelta();
        }

        emit LosingPrincipalAllocated(
            roundId, principal.playerRef, stakeAmount, gameFundAmount, companyAmount
        );
    }

    /// @notice Records exact principal after the Vault has forwarded the matching AUC in this transaction.
    /// @dev The Vault must call this before controller confirmation; any later revert rolls this record back.
    function recordStakePrincipal(bytes32 roundId) external {
        if (!vaultConfigured || msg.sender != vault) revert OnlyStakeVault();
        if (address(stakeController) == address(0)) revert InvalidStakeController();
        if (roundId == bytes32(0)) revert InvalidRoundTerms();
        if (roundPrincipal[roundId].state != PrincipalState.NONE) revert PrincipalAlreadyRecorded();

        (bytes32 playerRef, address playerWallet, uint256 amount, uint8 status) =
            stakeController.getStakeTerms(roundId);
        // Controller status OPEN is enum value 1.
        if (playerRef == bytes32(0) || playerWallet == address(0) || amount == 0 || status != 1) {
            revert InvalidRoundTerms();
        }

        uint256 requiredBacking = protectedPrincipalLiability() + amount;
        uint256 currentBalance = token.balanceOf(address(this));
        if (currentBalance < requiredBacking) {
            revert InsufficientPrincipalBacking(currentBalance, requiredBacking);
        }

        roundPrincipal[roundId] = Principal({
            playerRef: playerRef,
            playerWallet: playerWallet,
            amount: amount,
            state: PrincipalState.HELD
        });
        totalHeldPrincipal += amount;

        emit StakePrincipalRecorded(roundId, playerRef, playerWallet, amount);
    }
}
