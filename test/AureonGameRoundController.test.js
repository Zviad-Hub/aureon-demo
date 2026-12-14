const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonGameRoundController", function () {
  let owner, operator, custody, randomness, player, outsider, registry, adapter, treasury, controller, vaultCaller;
  const gameId = ethers.id("AUREON_CONTROLLER_TEST");
  const rulesHash = ethers.id("controller-rules-v1");
  const config = ethers.toUtf8Bytes("controller-config-v1");
  const configurationHash = ethers.keccak256(config);
  const playerRef = ethers.id("player-ref");
  const protocolHash = ethers.id("protocol-v1");

  async function deployAdapter(version = 1, rules = rulesHash, configHash = configurationHash) {
    const F = await ethers.getContractFactory("MockAureonGameAdapter");
    const a = await F.deploy(gameId, version, rules, configHash);
    await a.waitForDeployment();
    return a;
  }

  async function openParams(overrides = {}) {
    return {
      roundId: ethers.id("controller-round-1"),
      gameId,
      gameVersion: 1,
      playerRef,
      playerWallet: player.address,
      protocolHash,
      stakeAmount: 100,
      config,
      ...overrides
    };
  }

  beforeEach(async function () {
    [owner, operator, custody, randomness, player, outsider] = await ethers.getSigners();
    const RF = await ethers.getContractFactory("AureonGameAdapterRegistry");
    registry = await RF.deploy(owner.address);
    await registry.waitForDeployment();
    adapter = await deployAdapter();
    await registry.registerAdapter(await adapter.getAddress());

    const TF = await ethers.getContractFactory("MockGameTreasuryBalance");
    treasury = await TF.deploy(1000);
    await treasury.waitForDeployment();

    const CF = await ethers.getContractFactory("AureonGameRoundController");
    controller = await CF.deploy(owner.address, await registry.getAddress(), await treasury.getAddress());
    await controller.waitForDeployment();
    await controller.setOperator(operator.address, true);
    await controller.setCustodyVerifier(custody.address, true);
    await controller.setRandomnessVerifier(randomness.address, true);
    await controller.setRiskPolicy(50, 25);
    const VaultCaller = await ethers.getContractFactory("MockAureonStakeVaultCaller");
    vaultCaller = await VaultCaller.deploy();
    await vaultCaller.waitForDeployment();
    await controller.configureStakeVault(await vaultCaller.getAddress());
  });

  it("resolves a registered adapter and reserves its computed maximum outflow", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    const round = await controller.getRound(p.roundId);
    expect(round.adapterSnapshot.gameId).to.equal(gameId);
    expect(round.adapterSnapshot.adapter).to.equal(await adapter.getAddress());
    expect(round.adapterSnapshot.rulesHash).to.equal(rulesHash);
    expect(round.maximumPlayerOutflow).to.equal(200);
    expect(await controller.availableBalance()).to.equal(725);
    expect((await controller.totals())[0]).to.equal(200);
    expect(await controller.getFrozenConfig(p.roundId)).to.equal(ethers.hexlify(config));
  });

  it("rejects callers without the operator role", async function () {
    await expect(controller.connect(outsider).openRound(await openParams()))
      .to.be.revertedWithCustomError(controller, "UnauthorizedOperator");
  });

  it("pauses new rounds but preserves resolution of already-opened rounds", async function () {
    const existing = await openParams({ roundId: ethers.id("controller-round-before-pause") });
    await controller.connect(operator).openRound(existing);

    await expect(controller.connect(outsider).emergencyPause())
      .to.be.revertedWithCustomError(controller, "OwnableUnauthorizedAccount");
    await expect(controller.emergencyPause())
      .to.emit(controller, "EmergencyPauseChanged")
      .withArgs(true);
    expect(await controller.paused()).to.equal(true);

    const blocked = await openParams({ roundId: ethers.id("controller-round-during-pause") });
    await expect(controller.connect(operator).openRound(blocked))
      .to.be.revertedWithCustomError(controller, "SystemPaused");

    // The pre-existing round can still accept its exact stake and reach a final result.
    await vaultCaller.confirm(await controller.getAddress(), existing.roundId, existing.stakeAmount);
    await controller.connect(randomness).finalizeRound(existing.roundId, ethers.id("pause-safe-randomness"));
    expect((await controller.getRound(existing.roundId)).status).to.equal(4); // LOSS_FINALIZED

    await expect(controller.connect(outsider).resumeAfterReview())
      .to.be.revertedWithCustomError(controller, "OwnableUnauthorizedAccount");
    await expect(controller.resumeAfterReview())
      .to.emit(controller, "EmergencyPauseChanged")
      .withArgs(false);
    expect(await controller.paused()).to.equal(false);

    await controller.connect(operator).openRound(await openParams({
      roundId: ethers.id("controller-round-after-resume")
    }));
  });

  it("rejects an unregistered game version and a non-canonical configuration", async function () {
    await expect(controller.connect(operator).openRound(await openParams({ gameVersion: 2 })))
      .to.be.revertedWithCustomError(registry, "VersionNotRegistered");
    await expect(controller.connect(operator).openRound(await openParams({ config: ethers.toUtf8Bytes("other") })))
      .to.be.revertedWithCustomError(controller, "InvalidConfiguration");
  });

  it("fails closed if the registered adapter identity changes", async function () {
    await adapter.setRulesHash(ethers.id("tampered"));
    await expect(controller.connect(operator).openRound(await openParams()))
      .to.be.revertedWithCustomError(registry, "AdapterIdentityChanged");
  });

  it("cannot overbook the treasury after reserving concurrent maximum outflow", async function () {
    const first = await openParams();
    await controller.connect(operator).openRound(first);
    const second = await openParams({ roundId: ethers.id("controller-round-2"), stakeAmount: 400 });
    await expect(controller.connect(operator).openRound(second)).to.be.reverted;
    expect((await controller.totals())[0]).to.equal(200);
  });

  it("pins the stake amount and rejects the legacy verifier-only confirmation bypass", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    const opened = await controller.getRound(p.roundId);
    expect(opened.stakeAmount).to.equal(p.stakeAmount);
    await expect(controller.connect(custody).confirmStake(p.roundId, p.stakeAmount))
      .to.be.revertedWithCustomError(controller, "StakeMustUseVault");
    expect((await controller.getRound(p.roundId)).status).to.equal(1);
  });


  it("exposes frozen stake terms and accepts confirmation only from its one-time Vault", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    const terms = await controller.getStakeTerms(p.roundId);
    expect(terms.playerRef).to.equal(playerRef);
    expect(terms.playerWallet).to.equal(player.address);
    expect(terms.stakeAmount).to.equal(p.stakeAmount);
    expect(terms.status).to.equal(1);

    await expect(controller.connect(outsider).confirmStakeFromVault(p.roundId, p.stakeAmount))
      .to.be.revertedWithCustomError(controller, "UnauthorizedStakeVault");

    await expect(controller.configureStakeVault(await vaultCaller.getAddress()))
      .to.be.revertedWithCustomError(controller, "StakeVaultAlreadyConfigured");

    await expect(vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount - 1))
      .to.be.revertedWithCustomError(controller, "StakeAmountMismatch")
      .withArgs(p.stakeAmount - 1, p.stakeAmount);
    expect((await controller.getRound(p.roundId)).status).to.equal(1);

    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    expect((await controller.getRound(p.roundId)).status).to.equal(2);
  });

  it("requires the Vault for stake confirmation while custody verifier can only cancel an unstaked round", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await expect(controller.connect(outsider).confirmStakeFromVault(p.roundId, p.stakeAmount))
      .to.be.revertedWithCustomError(controller, "UnauthorizedStakeVault");
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    expect((await controller.getRound(p.roundId)).status).to.equal(2);

    const p2 = await openParams({ roundId: ethers.id("controller-round-cancel") });
    await controller.connect(operator).openRound(p2);
    await controller.connect(custody).cancelUnstakedRound(p2.roundId);
    expect((await controller.getRound(p2.roundId)).status).to.equal(5);
  });

  it("only the randomness verifier can finalize, and finalization re-resolves the pinned adapter", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await expect(controller.connect(outsider).finalizeRound(p.roundId, ethers.id("randomness")))
      .to.be.revertedWithCustomError(controller, "UnauthorizedRandomnessVerifier");
    await controller.connect(randomness).finalizeRound(p.roundId, ethers.id("randomness"));
    const round = await controller.getRound(p.roundId);
    expect(round.status).to.equal(4); // Mock adapter's payable is zero.
    expect(await controller.resultDigests(p.roundId)).to.equal(ethers.zeroPadValue("0x01", 32));
    expect((await controller.totals())[0]).to.equal(0);
  });

  it("cannot finalize a round before Vault stake confirmation or finalize it twice", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);

    await expect(controller.connect(randomness).finalizeRound(p.roundId, ethers.id("premature-randomness")))
      .to.be.reverted;

    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await controller.connect(randomness).finalizeRound(p.roundId, ethers.id("first-randomness"));
    const finalized = await controller.getRound(p.roundId);
    const digest = await controller.resultDigests(p.roundId);
    const totalsAfterFirst = await controller.totals();

    await expect(controller.connect(randomness).finalizeRound(p.roundId, ethers.id("replay-randomness")))
      .to.be.reverted;

    const afterReplay = await controller.getRound(p.roundId);
    expect(afterReplay.status).to.equal(finalized.status);
    expect(afterReplay.payableAmount).to.equal(finalized.payableAmount);
    expect(await controller.resultDigests(p.roundId)).to.equal(digest);
    expect(await controller.totals()).to.deep.equal(totalsAfterFirst);
  });

  it("records a positive finalized payable as an exact outstanding obligation", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await adapter.setPayableAmount(150);

    await controller.connect(randomness).finalizeRound(p.roundId, ethers.id("positive-payable-randomness"));

    const round = await controller.getRound(p.roundId);
    const [exposure, obligations] = await controller.totals();
    expect(round.status).to.equal(3); // RESULT_FINALIZED
    expect(round.payableAmount).to.equal(150);
    expect(exposure).to.equal(0);
    expect(obligations).to.equal(150);
    expect(await controller.availableBalance()).to.equal(775);
  });

  it("exposes immutable settlement terms only after finalization", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);

    let terms = await controller.getSettlementTerms(p.roundId);
    expect(terms.playerRef).to.equal(playerRef);
    expect(terms.playerWallet).to.equal(player.address);
    expect(terms.exactPayableAmount).to.equal(0);
    expect(terms.rulesVersion).to.equal(rulesHash);
    expect(terms.status).to.equal(1); // OPEN: read-only data, not yet payable.

    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await adapter.setPayableAmount(150);
    await controller.connect(randomness).finalizeRound(p.roundId, ethers.id("settlement-terms-randomness"));

    terms = await controller.getSettlementTerms(p.roundId);
    expect(terms.playerRef).to.equal(playerRef);
    expect(terms.playerWallet).to.equal(player.address);
    expect(terms.exactPayableAmount).to.equal(150);
    expect(terms.rulesVersion).to.equal(rulesHash);
    expect(terms.status).to.equal(3); // RESULT_FINALIZED
  });

  it("rejects zero randomness and preserves the exposure reservation", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await expect(controller.connect(randomness).finalizeRound(p.roundId, ethers.ZeroHash))
      .to.be.revertedWithCustomError(controller, "InvalidRandomness");
    expect((await controller.totals())[0]).to.equal(200);
  });

  it("uses the live treasury balance and global risk buffer when opening rounds", async function () {
    await treasury.setBalance(100);
    const p = await openParams();
    await expect(controller.connect(operator).openRound(p)).to.be.reverted;
    expect((await controller.totals())[0]).to.equal(0);
  });

  it("clears a finalized payout obligation only through the configured Vault and for the exact amount", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);
    await adapter.setPayableAmount(150);
    await controller.connect(randomness).finalizeRound(p.roundId, ethers.id("funded-settlement-randomness"));

    await expect(controller.connect(outsider).markSettlementFunded(p.roundId, 150))
      .to.be.revertedWithCustomError(controller, "UnauthorizedStakeVault");
    await expect(vaultCaller.markFunded(await controller.getAddress(), p.roundId, 149))
      .to.be.revertedWithCustomError(controller, "FundingAmountMismatch")
      .withArgs(149, 150);

    let [exposure, obligations] = await controller.totals();
    expect(exposure).to.equal(0);
    expect(obligations).to.equal(150);
    expect((await controller.getRound(p.roundId)).status).to.equal(3);

    await vaultCaller.markFunded(await controller.getAddress(), p.roundId, 150);
    [exposure, obligations] = await controller.totals();
    expect(exposure).to.equal(0);
    expect(obligations).to.equal(0);
    expect((await controller.getRound(p.roundId)).status).to.equal(6);

    await expect(vaultCaller.markFunded(await controller.getAddress(), p.roundId, 150))
      .to.be.reverted;
    [exposure, obligations] = await controller.totals();
    expect(obligations).to.equal(0);
  });
  it("rejects a deterministic result above the reserved maximum and preserves all exposure", async function () {
    const p = await openParams();
    await controller.connect(operator).openRound(p);
    await vaultCaller.confirm(await controller.getAddress(), p.roundId, p.stakeAmount);

    // The test adapter reserves 2x stake (200); force an impossible 201-unit result.
    await adapter.setPayableAmount(201);
    await expect(
      controller.connect(randomness).finalizeRound(p.roundId, ethers.id("over-limit-randomness"))
    ).to.be.revertedWithCustomError(controller, "PayableExceedsExposure")
      .withArgs(201, 200);

    const round = await controller.getRound(p.roundId);
    const [exposure, obligations] = await controller.totals();
    expect(round.status).to.equal(2); // STAKE_CONFIRMED: failed finalization changed nothing.
    expect(round.payableAmount).to.equal(0);
    expect(exposure).to.equal(200);
    expect(obligations).to.equal(0);
  });

});
