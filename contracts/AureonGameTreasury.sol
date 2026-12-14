// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AureonSegmentBase} from "./AureonSegmentBase.sol";

interface IAureonStakeTermsController {
    function getStakeTerms(bytes32 roundId)
        external
        view
        returns (bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status);

    function gameTreasury() external view returns (address);
    function stakeVault() external view returns (address);
}

/// @notice Isolated per-round record of player principal received by the Game Treasury.
/// @dev Does not decide whether principal is consumed, returned or allocated after a normal game result.
contract AureonGameTreasury is AureonSegmentBase {
    enum PrincipalState {
        NONE,
        HELD,
        ALLOCATED,
        REFUNDABLE,
        REFUNDED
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

    error StakeControllerAlreadyConfigured();
    error InvalidStakeController();
    error OnlyStakeVault();
    error InvalidRoundTerms();
    error PrincipalAlreadyRecorded();
    error InsufficientPrincipalBacking(uint256 balance, uint256 required);

    event StakeControllerConfigured(address indexed controller);
    /// @notice Game liquidity excluding principal still held, allocated or refundable to players.
    /// @dev Fails closed if the protected principal subledger is not fully backed.
    function availableGameLiquidity() external view returns (uint256) {
        if (!tokenConfigured) revert InvalidStakeController();
        uint256 protectedPrincipal = totalHeldPrincipal + totalAllocatedPrincipal + totalRefundablePrincipal;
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

        uint256 requiredBacking = totalHeldPrincipal + amount;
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
