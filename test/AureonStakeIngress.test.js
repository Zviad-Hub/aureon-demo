const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("AUREON atomic player stake ingress", function () {
  const parse = ethers.parseEther;
  const gameId = ethers.id("AUREON_INGRESS_TEST");
  const rulesHash = ethers.id("ingress-rules-v1");
  const config = ethers.toUtf8Bytes("ingress-config-v1");
  const playerRef = ethers.id("ingress-player-ref");
  const protocolHash = ethers.id("ingress-protocol-v1");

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
      "AureonTreasuryVault", owner.address,
      await game.getAddress(), await protection.getAddress(),
      await jackpot.getAddress(), await company.getAddress()
    );
    const token = await deploy("AureonToken", player.address, await vault.getAddress());

    await vault.configureToken(await token.getAddress());
    for (const segment of [game, protection, jackpot, company]) {
      await segment.configureVault(await vault.getAddress());
      await segment.configureToken(await token.getAddress());
    }

    // Seed the Game Treasury with a test reserve so the controller can reserve max player outflow.
    const vaultAddress = await vault.getAddress();
    await network.provider.send("hardhat_setBalance", [vaultAddress, "0x1000000000000000000"]);
    await network.provider.send("hardhat_impersonateAccount", [vaultAddress]);
    const vaultSigner = await ethers.getSigner(vaultAddress);
    await token.connect(vaultSigner).transfer(await game.getAddress(), parse("1000"));

    const registry = await deploy("AureonGameAdapterRegistry", owner.address);
    const adapter = await deploy(
      "MockAureonGameAdapter", gameId, 1, rulesHash, ethers.keccak256(config)
    );
    await registry.registerAdapter(await adapter.getAddress());

    const controller = await deploy(
      "AureonGameRoundController", owner.address,
      await registry.getAddress(), await game.getAddress()
    );
    await controller.setOperator(owner.address, true);
    await controller.configureStakeVault(vaultAddress);
    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    const roundId = ethers.id("ingress-round-1");
    const stakeAmount = parse("10");
    await controller.openRound({
      roundId,
      gameId,
      gameVersion: 1,
      playerRef,
      playerWallet: player.address,
      protocolHash,
      stakeAmount,
      config
    });

    return { owner, player, outsider, game, vault, token, controller, roundId, stakeAmount, vaultSigner };
  }

  it("moves exact stake into Game Treasury and confirms the round atomically", async function () {
    const { player, game, vault, token, controller, roundId, stakeAmount } = await setup();
    const playerBefore = await token.balanceOf(player.address);
    const vaultBefore = await token.balanceOf(await vault.getAddress());
    const gameBefore = await token.balanceOf(await game.getAddress());

    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);

    expect(await token.balanceOf(player.address)).to.equal(playerBefore - stakeAmount);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBefore);
    expect(await token.balanceOf(await game.getAddress())).to.equal(gameBefore + stakeAmount);
    expect(await token.allowance(player.address, await vault.getAddress())).to.equal(0n);

    const principal = await game.roundPrincipal(roundId);
    expect(principal.playerRef).to.equal(playerRef);
    expect(principal.playerWallet).to.equal(player.address);
    expect(principal.amount).to.equal(stakeAmount);
    expect(principal.state).to.equal(1);
    expect(await game.totalHeldPrincipal()).to.equal(stakeAmount);
    expect(await game.availableGameLiquidity()).to.equal(parse("1000"));
    // Controller liquidity also subtracts this round's reserved maximum outflow (20 AUC).
    expect(await controller.availableBalance()).to.equal(parse("980"));
    expect((await controller.getRound(roundId)).status).to.equal(2);

    // The 10 AUC player principal is held, not free liquidity. A second
    // round requiring 1,002 AUC must not borrow against the 1,010 AUC balance.
    await expect(controller.openRound({
      roundId: ethers.id("ingress-round-2"),
      gameId,
      gameVersion: 1,
      playerRef: ethers.id("ingress-player-ref-2"),
      playerWallet: player.address,
      protocolHash,
      stakeAmount: parse("501"),
      config
    })).to.be.reverted;
  });

  it("keeps interleaved round principals fully excluded from free liquidity", async function () {
    const { owner, player, game, vault, token, controller, roundId, stakeAmount } = await setup();
    const secondRoundId = ethers.id("ingress-round-interleaved-2");
    const secondStake = parse("15");

    await controller.openRound({
      roundId: secondRoundId,
      gameId,
      gameVersion: 1,
      playerRef: ethers.id("ingress-player-ref-interleaved-2"),
      playerWallet: player.address,
      protocolHash,
      stakeAmount: secondStake,
      config
    });

    const playerBefore = await token.balanceOf(player.address);
    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);

    await token.connect(player).approve(await vault.getAddress(), secondStake);
    await vault.connect(player).depositRoundStake(secondRoundId, secondStake);

    expect(await token.balanceOf(player.address)).to.equal(playerBefore - stakeAmount - secondStake);
    expect(await game.totalHeldPrincipal()).to.equal(stakeAmount + secondStake);
    expect((await game.roundPrincipal(roundId)).amount).to.equal(stakeAmount);
    expect((await game.roundPrincipal(secondRoundId)).amount).to.equal(secondStake);
    expect((await game.roundPrincipal(roundId)).state).to.equal(1);
    expect((await game.roundPrincipal(secondRoundId)).state).to.equal(1);

    // The two held principals are liabilities, not operating liquidity.
    expect(await game.availableGameLiquidity()).to.equal(parse("1000"));
    // Both rounds still reserve their independent maximum outflows (20 + 30 AUC).
    expect(await controller.availableBalance()).to.equal(parse("950"));
    expect((await controller.getRound(roundId)).status).to.equal(2);
    expect((await controller.getRound(secondRoundId)).status).to.equal(2);
  });

  it("rejects wrong caller, wrong amount and non-exact allowance without moving tokens", async function () {
    const { player, outsider, game, vault, token, controller, roundId, stakeAmount } = await setup();
    const playerBefore = await token.balanceOf(player.address);
    const vaultBefore = await token.balanceOf(await vault.getAddress());
    const gameBefore = await token.balanceOf(await game.getAddress());

    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await expect(vault.connect(outsider).depositRoundStake(roundId, stakeAmount))
      .to.be.revertedWithCustomError(vault, "InvalidStakeTerms");
    await expect(vault.connect(player).depositRoundStake(roundId, stakeAmount - 1n))
      .to.be.revertedWithCustomError(vault, "InvalidStakeTerms");

    await token.connect(player).approve(await vault.getAddress(), stakeAmount * 2n);
    await expect(vault.connect(player).depositRoundStake(roundId, stakeAmount))
      .to.be.revertedWithCustomError(vault, "ExactAllowanceRequired")
      .withArgs(stakeAmount * 2n, stakeAmount);

    expect(await token.balanceOf(player.address)).to.equal(playerBefore);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBefore);
    expect(await token.balanceOf(await game.getAddress())).to.equal(gameBefore);
    expect((await controller.getRound(roundId)).status).to.equal(1);
    expect((await game.roundPrincipal(roundId)).state).to.equal(0);
  });

  it("blocks stake ingress while paused without moving player funds, then resumes safely", async function () {
    const { player, game, vault, token, controller, roundId, stakeAmount } = await setup();
    const playerBefore = await token.balanceOf(player.address);
    const vaultBefore = await token.balanceOf(await vault.getAddress());
    const gameBefore = await token.balanceOf(await game.getAddress());

    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.emergencyPause();

    await expect(vault.connect(player).depositRoundStake(roundId, stakeAmount))
      .to.be.revertedWithCustomError(vault, "StakeIngressPaused");

    expect(await token.balanceOf(player.address)).to.equal(playerBefore);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBefore);
    expect(await token.balanceOf(await game.getAddress())).to.equal(gameBefore);
    expect((await controller.getRound(roundId)).status).to.equal(1);
    expect((await game.roundPrincipal(roundId)).state).to.equal(0);

    await vault.resumeAfterReview();
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);

    expect(await token.balanceOf(player.address)).to.equal(playerBefore - stakeAmount);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBefore);
    expect(await token.balanceOf(await game.getAddress())).to.equal(gameBefore + stakeAmount);
    expect((await controller.getRound(roundId)).status).to.equal(2);
    expect((await game.roundPrincipal(roundId)).state).to.equal(1);
  });

  it("keeps player principal protected after a zero-payable finalized result", async function () {
    const { owner, player, game, vault, token, controller, roundId, stakeAmount } = await setup();
    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);

    await controller.setRandomnessVerifier(owner.address, true);
    await controller.finalizeRound(roundId, ethers.id("verified-randomness-zero-payable"));

    // A zero-payable result is not, by itself, authority to consume or refund principal.
    // Until an explicit allocation/refund transition exists, the full stake remains protected.
    expect((await controller.getRound(roundId)).status).to.equal(4);
    expect((await game.roundPrincipal(roundId)).state).to.equal(1);
    expect(await game.totalHeldPrincipal()).to.equal(stakeAmount);
    expect(await game.availableGameLiquidity()).to.equal(parse("1000"));
  });


  it("rejects direct principal recording by a non-Vault caller", async function () {
    const { outsider, game, roundId } = await setup();

    await expect(game.connect(outsider).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "OnlyStakeVault");

    expect((await game.roundPrincipal(roundId)).state).to.equal(0);
    expect(await game.totalHeldPrincipal()).to.equal(0n);
  });

  it("rejects a second principal record for the same round", async function () {
    const { player, game, vault, vaultSigner, token, roundId, stakeAmount } = await setup();

    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);

    await expect(game.connect(vaultSigner).recordStakePrincipal(roundId))
      .to.be.revertedWithCustomError(game, "PrincipalAlreadyRecorded");

    expect((await game.roundPrincipal(roundId)).amount).to.equal(stakeAmount);
    expect((await game.roundPrincipal(roundId)).state).to.equal(1);
    expect(await game.totalHeldPrincipal()).to.equal(stakeAmount);
  });

  it("rejects replayed deposits after the round is confirmed", async function () {
    const { player, vault, token, controller, roundId, stakeAmount } = await setup();
    await token.connect(player).approve(await vault.getAddress(), stakeAmount);
    await vault.connect(player).depositRoundStake(roundId, stakeAmount);
    await token.connect(player).approve(await vault.getAddress(), stakeAmount);

    await expect(vault.connect(player).depositRoundStake(roundId, stakeAmount))
      .to.be.revertedWithCustomError(vault, "InvalidStakeTerms");
    expect((await controller.getRound(roundId)).status).to.equal(2);
  });
});
