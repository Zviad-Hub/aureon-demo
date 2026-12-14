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

    constructor(address treasury, address vault) {
        gameTreasury = treasury;
        stakeVault = vault;
    }

    function setTerms(bytes32 roundId, bytes32 playerRef, address playerWallet, uint256 stakeAmount, uint8 status)
        external
    {
        terms[roundId] = Terms(playerRef, playerWallet, stakeAmount, status);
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
