const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON real-controller settlement end-to-end", function () {
  const parse = ethers.parseEther;
  const gameId = ethers.id("AUREON_E2E_GAME");
  const rulesHash = ethers.id("AUREON_E2E_RULES_V1");
  const config = ethers.toUtf8Bytes("AUREON_E2E_CONFIG_V1");
  const protocolHash = ethers.id("AUREON_E2E_PROTOCOL_V1");

  it("opens, funds, finalizes and pays a round through the real Controller, Game Treasury, Vault and Protection Reserve", async function () {
    const [owner, player, outsider] = await ethers.getSigners();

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
    await controller.setRandomnessVerifier(owner.address, true);
    await controller.setRiskPolicy(0, 0);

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

    await token.connect(player).approve(await vault.getAddress(), stake);
    await vault.connect(player).depositRoundStake(roundId, stake);

    expect((await controller.getRound(roundId)).status).to.equal(2);
    expect((await game.roundPrincipal(roundId)).amount).to.equal(stake);
    expect(await game.totalHeldPrincipal()).to.equal(stake);
    expect(await game.availableGameLiquidity()).to.equal(parse("100"));

    await adapter.setPayableAmount(payout);
    await controller.finalizeRound(roundId, ethers.id("AUREON_E2E_VERIFIED_RANDOMNESS"));

    const finalized = await controller.getRound(roundId);
    expect(finalized.status).to.equal(3);
    expect(finalized.payableAmount).to.equal(payout);
    expect((await controller.totals())[1]).to.equal(payout);

    await vault.connect(outsider).fundPlayerSettlement(roundId);

    expect((await controller.getRound(roundId)).status).to.equal(6);
    expect((await controller.totals())[1]).to.equal(0);
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("95"));
    expect(await game.totalHeldPrincipal()).to.equal(stake);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(payout);
    expect(await protection.totalUnpaidLiability()).to.equal(payout);

    const claimId = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "bytes32"],
      [await vault.getAddress(), roundId]
    ));
    const claim = await protection.claims(claimId);
    expect(claim.playerRef).to.equal(playerRef);
    expect(claim.boundWallet).to.equal(player.address);
    expect(claim.roundId).to.equal(roundId);
    expect(claim.rulesVersion).to.equal(rulesHash);
    expect(claim.grossFunded).to.equal(payout);
    expect(claim.claimed).to.equal(false);

    const playerBeforeClaim = await token.balanceOf(player.address);
    await protection.connect(player).claim(claimId);
    expect(await token.balanceOf(player.address)).to.equal(playerBeforeClaim + payout);
    expect(await protection.totalUnpaidLiability()).to.equal(0);
    expect(await protection.totalClaimed()).to.equal(payout);
    expect((await protection.claims(claimId)).claimed).to.equal(true);

    await expect(protection.connect(outsider).claim(claimId))
      .to.be.revertedWithCustomError(protection, "AlreadyClaimed");
    expect(await game.totalHeldPrincipal()).to.equal(stake);
  });
});
