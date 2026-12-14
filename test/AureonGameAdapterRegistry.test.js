const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonGameAdapterRegistry", function () {
  let owner, other, registry;
  const gameId = ethers.id("AUREON_TEST_GAME");
  const rules1 = ethers.id("rules-v1");
  const config1 = ethers.id("config-v1");

  async function deployAdapter(version, rules = rules1, config = config1, id = gameId) {
    const Factory = await ethers.getContractFactory("MockAureonGameAdapter");
    const adapter = await Factory.deploy(id, version, rules, config);
    await adapter.waitForDeployment();
    return adapter;
  }

  beforeEach(async function () {
    [owner, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AureonGameAdapterRegistry");
    registry = await Factory.deploy(owner.address);
    await registry.waitForDeployment();
  });

  it("registers a contract adapter and pins its code and declared identity", async function () {
    const adapter = await deployAdapter(1);
    await expect(registry.registerAdapter(await adapter.getAddress()))
      .to.emit(registry, "AdapterVersionRegistered")
      .withArgs(gameId, 1, await adapter.getAddress(), await ethers.provider.getCode(await adapter.getAddress()).then(ethers.keccak256), rules1, config1);

    const record = await registry.resolve(gameId, 1);
    expect(record.adapter).to.equal(await adapter.getAddress());
    expect(record.rulesHash).to.equal(rules1);
    expect(record.configurationHash).to.equal(config1);
    expect(await registry.latestVersion(gameId)).to.equal(1);
  });

  it("rejects EOAs and unknown adapters", async function () {
    await expect(registry.registerAdapter(other.address)).to.be.revertedWithCustomError(registry, "InvalidAdapter");
    await expect(registry.resolve(gameId, 1)).to.be.revertedWithCustomError(registry, "VersionNotRegistered");
  });

  it("allows only the owner to append versions", async function () {
    const adapter = await deployAdapter(1);
    await expect(registry.connect(other).registerAdapter(await adapter.getAddress()))
      .to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
  });

  it("never permits overwriting or rolling back a game version", async function () {
    const v1 = await deployAdapter(1);
    const v2 = await deployAdapter(2, ethers.id("rules-v2"), ethers.id("config-v2"));
    await registry.registerAdapter(await v1.getAddress());
    await expect(registry.registerAdapter(await v1.getAddress()))
      .to.be.revertedWithCustomError(registry, "VersionNotIncreasing");
    await registry.registerAdapter(await v2.getAddress());
    const oldRecord = await registry.resolve(gameId, 1);
    const newRecord = await registry.resolve(gameId, 2);
    expect(oldRecord.adapter).to.equal(await v1.getAddress());
    expect(newRecord.adapter).to.equal(await v2.getAddress());
    expect(await registry.latestVersion(gameId)).to.equal(2);
  });

  it("fails closed if an adapter's declared identity changes after registration", async function () {
    const adapter = await deployAdapter(1);
    await registry.registerAdapter(await adapter.getAddress());
    await adapter.setRulesHash(ethers.id("tampered-rules"));
    await expect(registry.resolve(gameId, 1)).to.be.revertedWithCustomError(registry, "AdapterIdentityChanged");
  });

  it("keeps old version records readable after a newer version is added", async function () {
    const v1 = await deployAdapter(1);
    const v2 = await deployAdapter(2, ethers.id("rules-v2"), ethers.id("config-v2"));
    await registry.registerAdapter(await v1.getAddress());
    const before = await registry.getVersion(gameId, 1);
    await registry.registerAdapter(await v2.getAddress());
    const after = await registry.getVersion(gameId, 1);
    expect(after.adapter).to.equal(before.adapter);
    expect(after.adapterCodeHash).to.equal(before.adapterCodeHash);
    expect(after.rulesHash).to.equal(before.rulesHash);
  });

  it("demonstrates that a proxy can change delegated game logic while its runtime code hash stays constant", async function () {
    const Implementation = await ethers.getContractFactory("TestOnlyAdapterImplementation");
    const v1 = await Implementation.deploy(gameId, 1, rules1, config1, 10);
    const v2 = await Implementation.deploy(gameId, 1, rules1, config1, 999);
    await v1.waitForDeployment();
    await v2.waitForDeployment();

    const Proxy = await ethers.getContractFactory("TestOnlyUpgradeableAdapterProxy");
    const proxy = await Proxy.deploy(await v1.getAddress());
    await proxy.waitForDeployment();

    const proxyAddress = await proxy.getAddress();
    const proxyCodeHashBefore = ethers.keccak256(await ethers.provider.getCode(proxyAddress));
    const proxiedAdapter = await ethers.getContractAt("IAureonGameAdapter", proxyAddress);

    expect(await proxiedAdapter.gameId()).to.equal(gameId);
    expect(await proxiedAdapter.gameVersion()).to.equal(1);
    expect((await proxiedAdapter.deriveOutcome(ethers.ZeroHash, ethers.id("random"), "0x"))[1]).to.equal(10);

    await registry.registerAdapter(proxyAddress);
    const registered = await registry.getVersion(gameId, 1);
    expect(registered.adapterCodeHash).to.equal(proxyCodeHashBefore);

    await proxy.upgradeTo(await v2.getAddress());

    const proxyCodeHashAfter = ethers.keccak256(await ethers.provider.getCode(proxyAddress));
    expect(proxyCodeHashAfter).to.equal(proxyCodeHashBefore);

    // The current registry still resolves because proxy code and exposed metadata are unchanged.
    const resolved = await registry.resolve(gameId, 1);
    expect(resolved.adapter).to.equal(proxyAddress);
    expect(resolved.adapterCodeHash).to.equal(proxyCodeHashBefore);

    // But the actual game outcome logic has changed behind the same registered address.
    expect((await proxiedAdapter.deriveOutcome(ethers.ZeroHash, ethers.id("random"), "0x"))[1]).to.equal(999);
  });

  it("exposes no disable, delete, replace, transfer, or payout surface", async function () {
    const abi = (await ethers.getContractFactory("AureonGameAdapterRegistry")).interface;
    const names = abi.fragments.filter(x => x.type === "function").map(x => x.name);
    expect(names.some(name => /disable|delete|remove|replace|withdraw|claim|payout/i.test(name))).to.equal(false);
  });
});
