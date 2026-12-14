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

    const controller = await deploy(
      "MockAureonStakeTermsController",
      await game.getAddress(),
      await vault.getAddress()
    );
    await game.configureStakeController(await controller.getAddress());

    const vaultAddress = await vault.getAddress();
    await network.provider.send("hardhat_setBalance", [vaultAddress, "0x1000000000000000000"]);
    await network.provider.send("hardhat_impersonateAccount", [vaultAddress]);
    const vaultSigner = await ethers.getSigner(vaultAddress);

    return { owner, player, outsider, game, vault, token, controller, vaultSigner };
  }

  it("records one immutable principal only from the configured Vault and only for an OPEN round", async function () {
    const { player, game, controller, vaultSigner, outsider } = await setup();
    const roundId = ethers.id("principal-round-1");
    const playerRef = ethers.id("principal-player");
    const amount = parse("25");
    await controller.setTerms(roundId, playerRef, player.address, amount, 1);

    await expect(game.connect(outsider).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "OnlyStakeVault");

    await game.connect(vaultSigner).recordStakePrincipal(roundId);
    const record = await game.roundPrincipal(roundId);
    expect(record.playerRef).to.equal(playerRef);
    expect(record.playerWallet).to.equal(player.address);
    expect(record.amount).to.equal(amount);
    expect(record.state).to.equal(1);
    expect(await game.totalHeldPrincipal()).to.equal(amount);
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

  it("prevents controller rebinding and rejects a controller bound to different treasury wiring", async function () {
    const { owner, player, game, vault, controller } = await setup();
    await expect(game.configureStakeController(await controller.getAddress()))
      .to.be.revertedWithCustomError(game, "StakeControllerAlreadyConfigured");

    const Wrong = await ethers.getContractFactory("MockAureonStakeTermsController");
    const wrong = await Wrong.deploy(player.address, await vault.getAddress());
    await wrong.waitForDeployment();

    const freshGame = await deploy("AureonGameTreasury", owner.address);
    await freshGame.configureVault(await vault.getAddress());
    await freshGame.configureToken(await (await ethers.getContractAt("AureonToken", await vault.token())).getAddress());
    await expect(freshGame.configureStakeController(await wrong.getAddress()))
      .to.be.revertedWithCustomError(freshGame, "InvalidStakeController");
  });
});
