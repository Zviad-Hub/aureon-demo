// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MockAureonStakeTermsController {
    address public immutable gameTreasury;
    address public immutable stakeVault;

    struct Terms {
        bytes32 playerRef;
        address playerWallet;
        uint256 stakeAmount;
        uint8 status;
    }

    mapping(bytes32 => Terms) public terms;

    struct SettlementTerms {
        bytes32 playerRef;
        address playerWallet;
        uint256 payableAmount;
        bytes32 rulesVersion;
        uint8 status;
    }

    mapping(bytes32 => SettlementTerms) public settlementTerms;
    bool public failSettlementMark;

    constructor(address treasury, address vault) {
        gameTreasury = treasury;
        stakeVault = vault;
    }

    function setTerms(bytes32 roundId, bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status)
        external
    {
        terms[roundId] = Terms(playerRef, playerWallet, stakeAmount, status);
    }

    function setSettlementTerms(
        bytes32 roundId,
        bytes32 playerRef,
        address playerWallet,
        uint256 payableAmount,
        bytes32 rulesVersion,
        uint8 status
    ) external {
        settlementTerms[roundId] = SettlementTerms(
            playerRef, playerWallet, payableAmount, rulesVersion, status
        );
    }

    function setFailSettlementMark(bool fail) external {
        failSettlementMark = fail;
    }

    function markSettlementFunded(bytes32 roundId, uint256 exactFundingAmount) external {
        require(msg.sender == stakeVault, "ONLY_VAULT");
        require(!failSettlementMark, "MOCK_MARK_FAILED");
        SettlementTerms storage t = settlementTerms[roundId];
        require(t.status == 3 && t.payableAmount == exactFundingAmount, "BAD_FUNDING");
        t.status = 6;
    }

    function getSettlementTerms(bytes32 roundId)
        external
        view
        returns (
            bytes32 playerRef,
            address playerWallet,
            uint256 exactPayableAmount,
            bytes32 rulesVersion,
            uint8 status
        )
    {
        SettlementTerms memory t = settlementTerms[roundId];
        return (t.playerRef, t.playerWallet, t.payableAmount, t.rulesVersion, t.status);
    }

    function getStakeTerms(bytes32 roundId)
        external
        view
        returns (bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status)
    {
        Terms memory t = terms[roundId];
        return (t.playerRef, t.playerWallet, t.stakeAmount, t.status);
    }
}
