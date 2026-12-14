const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonGameRoundController", function () {
  let owner, operator, custody, randomness, player, outsider, registry, adapter, treasury, controller;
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

