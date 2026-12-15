const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON real-controller settlement end-to-end", function () {
  const parse = ethers.parseEther;
  const gameId = ethers.id("AUREON_E2E_GAME");
  const rulesHash = ethers.id("AUREON_E2E_RULES_V1");
  const config = ethers.toUtf8Bytes("AUREON_E2E_CONFIG_V1");
  const protocolHash = ethers.id("AUREON_E2E_PROTOCOL_V1");

  it("opens, funds, finalizes and pays a round through the real Controller, Game Treasury, Vault and Protection Reserve", async function () {
    const [owner, player, secondPlayer, outsider] = await ethers.getSigners();

    const Segment = async (name) => {
      const Factory = await ethers.getContractFactory(name);
      const instance = await Factory.deploy(owner.address);
      await instance.waitForDeployment();
      return instance;
    };

    const game = await Segment("AureonGameTreasury");
    const protection = await Segment("AureonPlayerProtectionReserve");
    const jackpot = await Segment("AureonJackpotTreasury");
    const company = await Segment("AureonCompanyTreasury");

    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(
      owner.address,
      await game.getAddress(),
      await protection.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    );
    await vault.waitForDeployment();

    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(player.address, await vault.getAddress());
    await token.waitForDeployment();

    await vault.configureToken(await token.getAddress());
    for (const segment of [game, protection, jackpot, company]) {
      await segment.configureVault(await vault.getAddress());
      await segment.configureToken(await token.getAddress());
    }
    await vault.configureSegmentBudgets([
      parse("60000000"),
      parse("20000000"),
      parse("10000000"),
      parse("9900000")
    ]);

    const Registry = await ethers.getContractFactory("AureonGameAdapterRegistry");
    const registry = await Registry.deploy(owner.address);
    await registry.waitForDeployment();

    const Adapter = await ethers.getContractFactory("MockAureonGameAdapter");
    const adapter = await Adapter.deploy(
      gameId,
      1,
      rulesHash,
      ethers.keccak256(config)
    );
    await adapter.waitForDeployment();
    await registry.registerAdapter(await adapter.getAddress());

    const Controller = await ethers.getContractFactory("AureonGameRoundController");
    const controller = await Controller.deploy(
      owner.address,
      await registry.getAddress(),
      await game.getAddress()
    );
    await controller.waitForDeployment();
    await controller.configureStakeVault(await vault.getAddress());
    await controller.setOperator(owner.address, true);
    await controller.setRiskPolicy(0, 0);

    const Coordinator = await ethers.getContractFactory("MockVRFCoordinatorV2Plus");
    const coordinator = await Coordinator.deploy();
    await coordinator.waitForDeployment();
    const VrfConsumer = await ethers.getContractFactory("AureonVrfRandomnessConsumer");
    const vrfConsumer = await VrfConsumer.deploy(
      await coordinator.getAddress(),
      await controller.getAddress(),
      77,
      ethers.id("AUREON_E2E_VRF_KEY_HASH"),
      12,
      250000,
      true
    );
    await vrfConsumer.waitForDeployment();
    await controller.setRandomnessVerifier(await vrfConsumer.getAddress(), true);

    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    // Fund real Game Treasury liquidity through the Vault's normal 48-hour release path.
    await vault.requestTransfer(0, parse("100"), false);
    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.executeRequest(1);

    const roundId = ethers.id("AUREON_E2E_ROUND_1");
    const playerRef = ethers.id("AUREON_E2E_PLAYER_1");
    const stake = parse("10");
    const payout = parse("15");
    const secondPayout = parse("20");
    const companyShare = (gross) => (gross * 700n) / 10_000n;
    const jackpotShare = (companyGross) => (companyGross * 100n) / 10_000n;
    const playerNet = (gross) => gross - companyShare(gross);
    const firstCompany = companyShare(payout);
    const secondCompany = companyShare(secondPayout);
    const firstJackpot = jackpotShare(firstCompany);
    const secondJackpot = jackpotShare(secondCompany);

    await controller.openRound({
      roundId,
      gameId,
      gameVersion: 1,
      playerRef,
      playerWallet: player.address,
      protocolHash,
      stakeAmount: stake,
      config
    });

    expect((await controller.getRound(roundId)).status).to.equal(1);
    expect(await game.availableGameLiquidity()).to.equal(parse("100"));

    // A second player's round is opened and staked before either payout is finalized.
    // This keeps both rounds outstanding at the same time and proves their reservations do not collide.
    const secondRoundId = ethers.id("AUREON_E2E_ROUND_2");
    const secondPlayerRef = ethers.id("AUREON_E2E_PLAYER_2");
    await controller.openRound({
      roundId: secondRoundId,
      gameId,
      gameVersion: 1,
      playerRef: secondPlayerRef,
      playerWallet: secondPlayer.address,
      protocolHash,
      stakeAmount: stake,
      config
    });

    // The fixed-supply test token initially allocates AUC to the first player only.
    await token.connect(player).transfer(secondPlayer.address, stake);
    await token.connect(player).approve(await vault.getAddress(), stake);
    await vault.connect(player).depositRoundStake(roundId, stake);
    await token.connect(secondPlayer).approve(await vault.getAddress(), stake);
    await vault.connect(secondPlayer).depositRoundStake(secondRoundId, stake);

    expect((await controller.getRound(roundId)).status).to.equal(2);
    expect((await controller.getRound(secondRoundId)).status).to.equal(2);
    expect((await game.roundPrincipal(roundId)).amount).to.equal(stake);
    expect((await game.roundPrincipal(secondRoundId)).amount).to.equal(stake);
    expect(await game.totalHeldPrincipal()).to.equal(stake * 2n);
    expect(await game.availableGameLiquidity()).to.equal(parse("100"));

    await vrfConsumer.requestRandomness(roundId);
    await vrfConsumer.requestRandomness(secondRoundId);
    const firstRequestId = await vrfConsumer.requestIdForRound(roundId);
    const secondRequestId = await vrfConsumer.requestIdForRound(secondRoundId);
    await coordinator.fulfill(await vrfConsumer.getAddress(), secondRequestId, 20261214);
    await coordinator.fulfill(await vrfConsumer.getAddress(), firstRequestId, 20261213);

    await adapter.setPayableAmount(payout);
    await vrfConsumer.finalizeFromVrf(firstRequestId);
    await adapter.setPayableAmount(secondPayout);
    await vrfConsumer.finalizeFromVrf(secondRequestId);

    const finalized = await controller.getRound(roundId);
    const secondFinalized = await controller.getRound(secondRoundId);
    expect(finalized.status).to.equal(3);
    expect(finalized.payableAmount).to.equal(payout);
    expect(secondFinalized.status).to.equal(3);
    expect(secondFinalized.payableAmount).to.equal(secondPayout);
    expect((await controller.totals())[1]).to.equal(payout + secondPayout);

    // Any caller may trigger either fixed-destination payout; each round funds its own claim.
    await expect(vault.connect(outsider).fundPlayerSettlement(roundId))
      .to.emit(vault, "WinningRoundRevenueSplit")
      .withArgs(roundId, payout, playerNet(payout), firstCompany, firstCompany - firstJackpot, firstJackpot);
    await vault.connect(outsider).fundPlayerSettlement(secondRoundId);

    expect((await controller.getRound(roundId)).status).to.equal(6);
    expect((await controller.getRound(secondRoundId)).status).to.equal(6);
    expect((await controller.totals())[1]).to.equal(0);
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("85"));
    expect(await game.totalHeldPrincipal()).to.equal(stake * 2n);
    expect(await game.protectedPrincipalLiability()).to.equal(stake * 2n);
    expect(await game.availableGameLiquidity()).to.equal(parse("65"));
    // Game Treasury custody is fully partitioned: protected principal + free liquidity.
    expect(await token.balanceOf(await game.getAddress())).to.equal(
      (await game.protectedPrincipalLiability()) + (await game.availableGameLiquidity())
    );
    expect(await token.balanceOf(await protection.getAddress())).to.equal(playerNet(payout) + playerNet(secondPayout));
    expect(await protection.totalUnpaidLiability()).to.equal(playerNet(payout) + playerNet(secondPayout));
    expect(await token.balanceOf(await company.getAddress())).to.equal(
      firstCompany - firstJackpot + secondCompany - secondJackpot
    );
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(firstJackpot + secondJackpot);
    expect(await protection.totalFunded()).to.equal(
      (await protection.totalClaimed()) + (await protection.totalUnpaidLiability())
    );

    const claimId = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "bytes32"],
      [await vault.getAddress(), roundId]
    ));
    const secondClaimId = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "bytes32"],
      [await vault.getAddress(), secondRoundId]
    ));
    const claim = await protection.claims(claimId);
    const secondClaim = await protection.claims(secondClaimId);
    expect(claim.playerRef).to.equal(playerRef);
    expect(claim.boundWallet).to.equal(player.address);
    expect(claim.roundId).to.equal(roundId);
    expect(claim.rulesVersion).to.equal(rulesHash);
    expect(claim.grossFunded).to.equal(playerNet(payout));
    expect(claim.claimed).to.equal(false);
    expect(secondClaim.playerRef).to.equal(secondPlayerRef);
    expect(secondClaim.boundWallet).to.equal(secondPlayer.address);
    expect(secondClaim.roundId).to.equal(secondRoundId);
    expect(secondClaim.rulesVersion).to.equal(rulesHash);
    expect(secondClaim.grossFunded).to.equal(playerNet(secondPayout));
    expect(secondClaim.claimed).to.equal(false);

    const playerBeforeClaim = await token.balanceOf(player.address);
    const secondPlayerBeforeClaim = await token.balanceOf(secondPlayer.address);
    await protection.connect(player).claim(claimId);
    await protection.connect(secondPlayer).claim(secondClaimId);
    expect(await token.balanceOf(player.address)).to.equal(playerBeforeClaim + playerNet(payout));
    expect(await token.balanceOf(secondPlayer.address)).to.equal(secondPlayerBeforeClaim + playerNet(secondPayout));
    expect(await protection.totalUnpaidLiability()).to.equal(0);
    expect(await protection.totalClaimed()).to.equal(playerNet(payout) + playerNet(secondPayout));
    expect(await protection.totalFunded()).to.equal(
      (await protection.totalClaimed()) + (await protection.totalUnpaidLiability())
    );
    expect(await token.balanceOf(await protection.getAddress())).to.equal(0);
    expect((await protection.claims(claimId)).claimed).to.equal(true);
    expect((await protection.claims(secondClaimId)).claimed).to.equal(true);

    await expect(protection.connect(outsider).claim(claimId))
      .to.be.revertedWithCustomError(protection, "AlreadyClaimed");
    expect(await game.totalHeldPrincipal()).to.equal(stake * 2n);

    // A third, zero-payable result is a loss result, not permission to consume
    // the player's principal or create a winnings claim.
    const lossRoundId = ethers.id("AUREON_E2E_ROUND_ZERO_PAYABLE");
    const lossPlayerRef = ethers.id("AUREON_E2E_PLAYER_ZERO_PAYABLE");
    await controller.openRound({
      roundId: lossRoundId,
      gameId,
      gameVersion: 1,
      playerRef: lossPlayerRef,
      playerWallet: secondPlayer.address,
      protocolHash,
      stakeAmount: stake,
      config
    });
    await token.connect(secondPlayer).approve(await vault.getAddress(), stake);
    await vault.connect(secondPlayer).depositRoundStake(lossRoundId, stake);
    await vrfConsumer.requestRandomness(lossRoundId);
    const lossRequestId = await vrfConsumer.requestIdForRound(lossRoundId);
    await coordinator.fulfill(await vrfConsumer.getAddress(), lossRequestId, 20261215);
    await adapter.setPayableAmount(0);
    await vrfConsumer.finalizeFromVrf(lossRequestId);

    const lossRound = await controller.getRound(lossRoundId);
    expect(lossRound.status).to.equal(4); // LOSS_FINALIZED
    expect(lossRound.payableAmount).to.equal(0);
    expect((await game.roundPrincipal(lossRoundId)).state).to.equal(1); // HELD before loss allocation
    expect(await game.totalHeldPrincipal()).to.equal(stake * 3n);
    expect(await game.protectedPrincipalLiability()).to.equal(stake * 3n);
    expect(await game.availableGameLiquidity()).to.equal(parse("65"));
    const protectionBalanceBeforeLossSettlement = await token.balanceOf(await protection.getAddress());
    await expect(vault.connect(outsider).fundPlayerSettlement(lossRoundId))
      .to.be.revertedWithCustomError(vault, "InvalidSettlementTerms");

    // The finalized 10 AUC losing stake is split atomically: 9.3 AUC remains
    // in Game Treasury; 0.7 AUC is the company share, of which 1% is carved
    // into Jackpot Treasury and the remainder reaches Company Treasury.
    await expect(vault.connect(outsider).allocateLosingRound(lossRoundId))
      .to.emit(vault, "LosingRoundRevenueSplit")
      .withArgs(lossRoundId, parse("0.7"), parse("0.693"), parse("0.007"));
    expect((await game.roundPrincipal(lossRoundId)).state).to.equal(5); // LOSS_ALLOCATED
    expect(await game.totalHeldPrincipal()).to.equal(stake * 2n);
    expect(await game.protectedPrincipalLiability()).to.equal(stake * 2n);
    expect(await game.totalGameFundLossAllocations()).to.equal(parse("9.3"));
    expect(await game.totalCompanyLossAllocations()).to.equal(parse("0.7"));
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("94.3"));
    expect(await game.availableGameLiquidity()).to.equal(parse("74.3"));
    const totalCompanyGross = firstCompany + secondCompany + parse("0.7");
    const totalJackpot = firstJackpot + secondJackpot + parse("0.007");
    expect(await token.balanceOf(await company.getAddress())).to.equal(
      firstCompany - firstJackpot + secondCompany - secondJackpot + parse("0.693")
    );
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(totalJackpot);
    expect(await vault.totalCompanyAllocationGross()).to.equal(totalCompanyGross);
    expect(await vault.totalCompanyTreasuryNet()).to.equal(totalCompanyGross - totalJackpot);
    expect(await vault.totalJackpotCompanyShare()).to.equal(totalJackpot);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(protectionBalanceBeforeLossSettlement);
    expect(await protection.totalUnpaidLiability()).to.equal(0);
    await expect(vault.connect(outsider).allocateLosingRound(lossRoundId))
      .to.be.revertedWithCustomError(game, "PrincipalAlreadyDisposed");
  });
});
