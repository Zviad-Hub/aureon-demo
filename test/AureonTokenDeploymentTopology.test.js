const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUC six-contract deployment topology rehearsal", function () {
  it("deploys the four fixed segments, Vault and one-time token, then verifies reciprocal wiring without allocating budgets", async function () {
    const [founder, personal] = await ethers.getSigners();

    const Game = await ethers.getContractFactory("AureonGameTreasury");
    const game = await Game.deploy(founder.address);
    await game.waitForDeployment();

    const Protection = await ethers.getContractFactory("AureonPlayerProtectionReserve");
    const protection = await Protection.deploy(founder.address);
    await protection.waitForDeployment();

    const Jackpot = await ethers.getContractFactory("AureonJackpotTreasury");
    const jackpot = await Jackpot.deploy(founder.address);
    await jackpot.waitForDeployment();

    const Company = await ethers.getContractFactory("AureonCompanyTreasury");
    const company = await Company.deploy(founder.address);
    await company.waitForDeployment();

    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(
      founder.address,
      await game.getAddress(),
      await protection.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    );
    await vault.waitForDeployment();

    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    // One-time reciprocal wiring; no segment budgets or release requests are created.
    await vault.configureToken(await token.getAddress());
    const segments = [game, protection, jackpot, company];
    for (let i = 0; i < segments.length; i++) {
      await segments[i].configureVault(await vault.getAddress());
      await segments[i].configureToken(await token.getAddress());
      expect(await segments[i].expectedSegment()).to.equal(i);
      expect(await segments[i].vault()).to.equal(await vault.getAddress());
      expect(await segments[i].token()).to.equal(await token.getAddress());
      expect(await segments[i].vaultConfigured()).to.equal(true);
      expect(await segments[i].tokenConfigured()).to.equal(true);
      expect(await token.isVaultSegmentRecipient(await segments[i].getAddress())).to.equal(true);
      expect(await segments[i].segmentBalance()).to.equal(0n);
    }

    expect(await vault.tokenConfigured()).to.equal(true);
    expect(await vault.token()).to.equal(await token.getAddress());
    expect(await vault.segmentBudgetsConfigured()).to.equal(false);
    expect(await vault.pendingReserved()).to.equal(0n);
    expect(await token.totalSupply()).to.equal(ethers.parseEther("100000000"));
    expect(await token.balanceOf(personal.address)).to.equal(ethers.parseEther("100000"));
    expect(await token.balanceOf(await vault.getAddress())).to.equal(ethers.parseEther("99900000"));
    expect(await token.balanceOf(founder.address)).to.equal(0n);

    // The reserve remains in the Vault until a separately approved budget policy exists.
    await expect(vault.configureSegmentBudgets([0n, 0n, 0n, 0n]))
      .to.be.revertedWithCustomError(vault, "InvalidSegmentConfiguration")
      .or.to.be.revertedWithCustomError(vault, "InvalidSegmentConfiguration");
  });
});
