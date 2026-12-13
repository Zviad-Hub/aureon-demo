const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON isolated segment foundation", function () {
  const parse = ethers.parseEther;

  async function deploy(name, owner) {
    const Factory = await ethers.getContractFactory(name);
    const instance = await Factory.deploy(owner);
    await instance.waitForDeployment();
    return instance;
  }

  it("wires four independent segment contracts and keeps their AUC balances isolated", async function () {
    const [owner, personal] = await ethers.getSigners();

    const game = await deploy("AureonGameTreasury", owner.address);
    const protection = await deploy("AureonPlayerProtectionReserve", owner.address);
    const jackpot = await deploy("AureonJackpotTreasury", owner.address);
    const company = await deploy("AureonCompanyTreasury", owner.address);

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
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await vault.configureToken(await token.getAddress());
    for (const segment of [game, protection, jackpot, company]) {
      await segment.configureToken(await token.getAddress());
      await segment.configureVault(await vault.getAddress());
      expect(await segment.vault()).to.equal(await vault.getAddress());
    }

    const amounts = ["100", "200", "300", "400"];
    for (let i = 0; i < 4; i++) {
      await vault.requestTransfer(i, parse(amounts[i]), false);
      await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
      await ethers.provider.send("evm_mine", []);
      await vault.executeRequest(i + 1);
    }

    expect(await game.segmentBalance()).to.equal(parse("100"));
    expect(await protection.segmentBalance()).to.equal(parse("200"));
    expect(await jackpot.segmentBalance()).to.equal(parse("300"));
    expect(await company.segmentBalance()).to.equal(parse("400"));
    // 1,000 AUC has been released from the original 99,900,000 AUC Vault reserve.
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99899000"));
  });

  it("prevents reconfiguration and has no direct segment release path", async function () {
    const [owner, other] = await ethers.getSigners();
    const segment = await deploy("AureonPlayerProtectionReserve", owner.address);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(owner.address, other.address);
    await token.waitForDeployment();

    await segment.configureToken(await token.getAddress());
    await expect(segment.configureToken(await token.getAddress()))
      .to.be.revertedWithCustomError(segment, "AlreadyConfigured");

    await expect(segment.releaseDisabled())
      .to.be.revertedWithCustomError(segment, "DirectReleaseDisabled");
  });
});
