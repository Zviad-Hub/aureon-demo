const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("AureonGameTreasury principal ledger", function () {
  const parse = ethers.parseEther;

  async function deploy(name, ...args) {
    const F = await ethers.getContractFactory(name);
    const c = await F.deploy(...args);
    await c.waitForDeployment();
    return c;
  }

  async function setup() {
    const [owner, player, outsider] = await ethers.getSigners();
    const game = await deploy("AureonGameTreasury", owner.address);
    const protection = await deploy("AureonPlayerProtectionReserve", owner.address);
    const jackpot = await deploy("AureonJackpotTreasury", owner.address);
    const company = await deploy("AureonCompanyTreasury", owner.address);
    const vault = await deploy(
      "AureonTreasuryVault",
      owner.address,
      await game.getAddress(),
      await protection.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    );
    const token = await deploy("AureonToken", player.address, await vault.getAddress());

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

    const controller = await deploy(
      "MockAureonStakeTermsController",
      await game.getAddress(),
      await vault.getAddress()
    );
    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    const vaultAddress = await vault.getAddress();
    await network.provider.send("hardhat_setBalance", [vaultAddress, "0x1000000000000000000"]);
    await network.provider.send("hardhat_impersonateAccount", [vaultAddress]);
    const vaultSigner = await ethers.getSigner(vaultAddress);

    return { owner, player, outsider, game, protection, jackpot, company, vault, token, controller, vaultSigner };
  }

  it("records one immutable principal only from the configured Vault and only for an OPEN round", async function () {
    const { player, game, token, controller, vaultSigner, outsider } = await setup();
    const roundId = ethers.id("principal-round-1");
    const playerRef = ethers.id("principal-player");
    const amount = parse("25");
    await controller.setTerms(roundId, playerRef, player.address, amount, 1);

    const vaultAddress = await game.vault();
    await token.connect(player).approve(vaultAddress, amount);
    await token.connect(vaultSigner).transferFrom(player.address, vaultAddress, amount);
    await token.connect(vaultSigner).transfer(await game.getAddress(), amount);

    await expect(game.connect(outsider).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "OnlyStakeVault");

    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    const record = await game.roundPrincipal(roundId);
    expect(record.playerRef).to.equal(playerRef);
    expect(record.playerWallet).to.equal(player.address);
    expect(record.amount).to.equal(amount);
    expect(record.state).to.equal(1);
    expect(await game.totalHeldPrincipal()).to.equal(amount);
    expect(await game.protectedPrincipalLiability()).to.equal(amount);
    expect(await game.availableGameLiquidity()).to.equal(0n);
    expect(await game.totalAllocatedPrincipal()).to.equal(0n);
    expect(await game.totalRefundablePrincipal()).to.equal(0n);
    expect(await game.totalRefundedPrincipal()).to.equal(0n);

    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "PrincipalAlreadyRecorded");
  });

  it("rejects missing, zero-value, or non-OPEN round terms", async function () {
    const { player, game, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-round-not-open");

    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "InvalidRoundTerms");

    await controller.setTerms(roundId, ethers.id("player"), player.address, 0, 1);
    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "InvalidRoundTerms");

    await controller.setTerms(roundId, ethers.id("player"), player.address, parse("1"), 2);
    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "InvalidRoundTerms");
    expect((await game.roundPrincipal(roundId)).state).to.equal(0);
  });

  it("fails closed when protected principal is no longer fully backed", async function () {
    const { player, game, token, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-underbacked-round");
    const amount = parse("25");
    await controller.setTerms(roundId, ethers.id("underbacked-player"), player.address, amount, 1);

    await token.connect(player).approve(await game.vault(), amount);
    await token.connect(vaultSigner).transferFrom(player.address, await game.vault(), amount);
    await token.connect(vaultSigner).transfer(await game.getAddress(), amount);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);

    const gameAddress = await game.getAddress();
    await network.provider.send("hardhat_setBalance", [gameAddress, "0x1000000000000000000"]);
    await network.provider.send("hardhat_impersonateAccount", [gameAddress]);
    const gameSigner = await ethers.getSigner(gameAddress);
    await token.connect(gameSigner).transfer(player.address, amount);

    expect(await token.balanceOf(gameAddress)).to.equal(0n);
    expect(await game.totalHeldPrincipal()).to.equal(amount);
    await expect(game.availableGameLiquidity())
      .to.be.revertedWithCustomError(game, "InsufficientPrincipalBacking")
      .withArgs(0n, amount);
  });


  it("does not record principal when the Game Treasury receives less than the frozen stake", async function () {
    const { player, game, token, controller, vault, vaultSigner } = await setup();
    const roundId = ethers.id("principal-partial-receipt-round");
    const amount = parse("25");
    await controller.setTerms(roundId, ethers.id("partial-receipt-player"), player.address, amount, 1);

    await token.connect(player).approve(await vault.getAddress(), amount);
    await token.connect(vaultSigner).transferFrom(player.address, await vault.getAddress(), amount);
    await token.connect(vaultSigner).transfer(await game.getAddress(), amount - 1n);

    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "InsufficientPrincipalBacking")
      .withArgs(amount - 1n, amount);

    expect((await game.roundPrincipal(roundId)).state).to.equal(0);
    expect(await game.totalHeldPrincipal()).to.equal(0n);
    expect(await game.totalAllocatedPrincipal()).to.equal(0n);
    expect(await game.totalRefundablePrincipal()).to.equal(0n);
    expect(await game.totalRefundedPrincipal()).to.equal(0n);
  });

  it("prevents controller rebinding after the one-time binding", async function () {
    const { game, controller } = await setup();
    await expect(game.configureStakeController(await controller.getAddress()))
      .to.be.revertedWithCustomError(game, "StakeControllerAlreadyConfigured");
  });

  it("releases only an exact finalized payout to the fixed Player Protection segment without spending principal", async function () {
    const { player, game, protection, token, controller, vaultSigner, outsider } = await setup();
    const roundId = ethers.id("principal-backed-payout-round");
    const playerRef = ethers.id("payout-player");
    const rulesVersion = ethers.id("payout-rules-v1");
    const principal = parse("25");
    const liquidity = parse("40");
    const payout = parse("10");

    await token.connect(vaultSigner).transfer(await game.getAddress(), principal + liquidity);
    await controller.setTerms(roundId, playerRef, player.address, principal, 1);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    await controller.setSettlementTerms(roundId, playerRef, player.address, payout, rulesVersion, 3);

    await expect(game.connect(outsider).releaseFinalizedPayout(roundId, payout))
      .to.be.revertedWithCustomError(game, "OnlyConfiguredVault");
    await expect(game.connect(vaultSigner).releaseFinalizedPayout(roundId, payout - 1n))
      .to.be.revertedWithCustomError(game, "InvalidSettlementTerms");

    const gameBefore = await token.balanceOf(await game.getAddress());
    const vaultBefore = await token.balanceOf(await game.vault());
    const protectionBefore = await token.balanceOf(await protection.getAddress());
    await game.connect(vaultSigner).releaseFinalizedPayout(roundId, payout);

    expect(gameBefore - await token.balanceOf(await game.getAddress())).to.equal(payout);
    expect((await token.balanceOf(await game.vault())) - vaultBefore).to.equal(payout);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(protectionBefore);
    expect(await game.totalHeldPrincipal()).to.equal(principal);
    expect(await game.availableGameLiquidity()).to.equal(liquidity - payout);
  });

  it("refuses a payout that would consume protected principal", async function () {
    const { player, game, protection, token, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-protection-payout-round");
    const playerRef = ethers.id("principal-protection-player");
    const principal = parse("25");
    const payout = parse("1");

    await token.connect(vaultSigner).transfer(await game.getAddress(), principal);
    await controller.setTerms(roundId, playerRef, player.address, principal, 1);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    await controller.setSettlementTerms(
      roundId, playerRef, player.address, payout, ethers.id("rules"), 3
    );

    await expect(game.connect(vaultSigner).releaseFinalizedPayout(roundId, payout))
      .to.be.revertedWithCustomError(game, "InsufficientFreeLiquidity")
      .withArgs(0, payout);
    expect(await token.balanceOf(await game.getAddress())).to.equal(principal);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(0);
  });

  it("keeps held principal non-withdrawable by the owner and exposes no unapproved disposition route", async function () {
    const { owner, player, game, token, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-no-owner-sweep");
    const principal = parse("25");
    await controller.setTerms(roundId, ethers.id("no-sweep-player"), player.address, principal, 1);

    await token.connect(vaultSigner).transfer(await game.getAddress(), principal);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);

    const functionNames = game.interface.fragments
      .filter((fragment) => fragment.type === "function")
      .map((fragment) => fragment.name);

    for (const forbidden of [
      "withdraw",
      "sweep",
      "rescueToken",
      "allocatePrincipal",
      "markPrincipalAllocated",
      "markPrincipalRefundable",
      "refundPrincipal"
    ]) {
      expect(functionNames, `unexpected principal disposition function: ${forbidden}`)
        .not.to.include(forbidden);
    }

    await expect(game.connect(owner).releaseDisabled())
      .to.be.revertedWithCustomError(game, "DirectReleaseDisabled");

    await expect(game.connect(owner).releaseFinalizedPayout(roundId, 1n))
      .to.be.revertedWithCustomError(game, "OnlyConfiguredVault");

    expect((await game.roundPrincipal(roundId)).state).to.equal(1); // HELD
    expect(await game.totalHeldPrincipal()).to.equal(principal);
    expect(await game.protectedPrincipalLiability()).to.equal(principal);
    expect(await game.availableGameLiquidity()).to.equal(0n);
    expect(await token.balanceOf(await game.getAddress())).to.equal(principal);
  });


  it("allocates exactly 93% of a finalized losing stake to Game Treasury and 7% to Company Treasury once", async function () {
    const { player, game, jackpot, company, vault, token, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-loss-allocation-93-7");
    const playerRef = ethers.id("loss-allocation-player");
    const stake = parse("100");
    const vaultBalanceBeforeStake = await token.balanceOf(await vault.getAddress());

    await token.connect(vaultSigner).transfer(await game.getAddress(), stake);
    await controller.setTerms(roundId, playerRef, player.address, stake, 1);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    await controller.setSettlementTerms(roundId, playerRef, player.address, 0, ethers.id("loss-rules-v1"), 4);

    await vault.allocateLosingRound(roundId);

    expect((await game.roundPrincipal(roundId)).state).to.equal(5); // LOSS_ALLOCATED
    expect(await game.totalHeldPrincipal()).to.equal(0);
    expect(await game.protectedPrincipalLiability()).to.equal(0);
    expect(await game.totalGameFundLossAllocations()).to.equal(parse("93"));
    expect(await game.totalCompanyLossAllocations()).to.equal(parse("7"));
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("93"));
    expect(await game.availableGameLiquidity()).to.equal(parse("93"));
    expect(await vault.totalCompanyAllocationGross()).to.equal(parse("7"));
    expect(await vault.totalCompanyTreasuryNet()).to.equal(parse("6.93"));
    expect(await vault.totalJackpotCompanyShare()).to.equal(parse("0.07"));
    expect(await token.balanceOf(await company.getAddress())).to.equal(parse("6.93"));
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(parse("0.07"));
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBalanceBeforeStake - stake);

    await expect(vault.allocateLosingRound(roundId))
      .to.be.revertedWithCustomError(game, "PrincipalAlreadyDisposed");
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("93"));
    expect(await token.balanceOf(await company.getAddress())).to.equal(parse("6.93"));
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(parse("0.07"));
  });

  it("does not allocate principal before a zero-payable LOSS_FINALIZED result", async function () {
    const { player, game, jackpot, company, vault, token, controller, vaultSigner } = await setup();
    const roundId = ethers.id("principal-loss-allocation-not-final");
    const stake = parse("100");
    await token.connect(vaultSigner).transfer(await game.getAddress(), stake);
    await controller.setTerms(roundId, ethers.id("not-final-player"), player.address, stake, 1);
    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    await controller.setSettlementTerms(roundId, ethers.id("not-final-player"), player.address, 0, ethers.id("rules"), 3);

    await expect(vault.allocateLosingRound(roundId))
      .to.be.revertedWithCustomError(vault, "InvalidLossAllocation");
    expect((await game.roundPrincipal(roundId)).state).to.equal(1); // HELD
    expect(await game.totalHeldPrincipal()).to.equal(stake);
    expect(await token.balanceOf(await game.getAddress())).to.equal(stake);
    expect(await token.balanceOf(await company.getAddress())).to.equal(0);
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(0);
  });
});
