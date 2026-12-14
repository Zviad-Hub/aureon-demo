const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonGameAdapterBase", function () {
  it("provides shared immutable metadata and canonical config validation", async function () {
    const gameId = ethers.id("AUREON_BASE_TEST");
    const rulesHash = ethers.id("base-rules-v1");
    const config = ethers.toUtf8Bytes("canonical-game-config-v1");
    const configHash = ethers.keccak256(config);
    const Factory = await ethers.getContractFactory("TestOnlyBaseAdapter");
    const adapter = await Factory.deploy(gameId, 1, rulesHash, configHash, 5);
    await adapter.waitForDeployment();

    expect(await adapter.gameId()).to.equal(gameId);
    expect(await adapter.gameVersion()).to.equal(1);
    expect(await adapter.rulesHash()).to.equal(rulesHash);
    expect(await adapter.configurationHash()).to.equal(configHash);
    expect(await adapter.validateRoundConfig(config)).to.equal(true);
    expect(await adapter.validateRoundConfig("0x")).to.equal(false);
    expect(await adapter.validateRoundConfig(ethers.toUtf8Bytes("different-config"))).to.equal(false);
    expect(await adapter.maximumPlayerOutflow(10, config)).to.equal(50);

    const random = ethers.id("verified-randomness");
    const outcome = await adapter.deriveOutcome(ethers.id("round-1"), random, config);
    expect(outcome.resultDigest).to.equal(ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ["bytes32", "bytes32", "bytes"],
        [ethers.id("round-1"), random, config]
      )
    ));
    expect(outcome.exactPlayerPayable).to.be.lessThanOrEqual(5);
  });

  it("rejects zero or incomplete adapter metadata", async function () {
    const Factory = await ethers.getContractFactory("TestOnlyBaseAdapter");
    const rules = ethers.id("rules");
    const configHash = ethers.id("config");
    await expect(Factory.deploy(ethers.ZeroHash, 1, rules, configHash, 5))
      .to.be.revertedWithCustomError(Factory, "InvalidAdapterMetadata");
    await expect(Factory.deploy(ethers.id("game"), 0, rules, configHash, 5))
      .to.be.revertedWithCustomError(Factory, "InvalidAdapterMetadata");
    await expect(Factory.deploy(ethers.id("game"), 1, ethers.ZeroHash, configHash, 5))
      .to.be.revertedWithCustomError(Factory, "InvalidAdapterMetadata");
    await expect(Factory.deploy(ethers.id("game"), 1, rules, ethers.ZeroHash, 5))
      .to.be.revertedWithCustomError(Factory, "InvalidAdapterMetadata");
  });
});
