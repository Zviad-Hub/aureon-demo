const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUC six-contract deployment topology rehearsal", function () {
  it("keeps founder owner and personal allocation recipient as explicit independent roles", async function () {
    const [founderOwner, personalAllocationRecipient] = await ethers.getSigners();

    const Game = await ethers.getContractFactory("AureonGameTreasury");
    const game = await Game.deploy(founderOwner.address);
    await game.waitForDeployment();

    const Protection = await ethers.getContractFactory("AureonPlayerProtectionReserve");
    const protection = await Protection.deploy(founderOwner.address);
    await protection.waitForDeployment();

    const Jackpot = await ethers.getContractFactory("AureonJackpotTreasury");
    const jackpot = await Jackpot.deploy(founderOwner.address);
    await jackpot.waitForDeployment();

    const Company = await ethers.getContractFactory("AureonCompanyTreasury");
    const company = await Company.deploy(founderOwner.address);
    await company.waitForDeployment();

    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(
      founderOwner.address,
      await game.getAddress(),
      await protection.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    );
    await vault.waitForDeployment();

    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personalAllocationRecipient.address, await vault.getAddress());
    await token.waitForDeployment();

    // One-time reciprocal wiring; no segment budgets or release requests are created.
    await vault.configureToken(await token.getAddress());
    const segments = [game, protection, jackpot, company];
    for (let i = 0; i < segments.length; i++) {
      await segments[i].configureVault(await vault.getAddress());
      await segments[i].configureToken(await token.getAddress());
      expect(await segments[i].owner()).to.equal(founderOwner.address);
      expect(await segments[i].expectedSegment()).to.equal(i);
      expect(await segments[i].vault()).to.equal(await vault.getAddress());
      expect(await segments[i].token()).to.equal(await token.getAddress());
      expect(await segments[i].vaultConfigured()).to.equal(true);
      expect(await segments[i].tokenConfigured()).to.equal(true);
      expect(await token.isVaultSegmentRecipient(await segments[i].getAddress())).to.equal(true);
      expect(await segments[i].segmentBalance()).to.equal(0n);
    }

    expect(await vault.owner()).to.equal(founderOwner.address);
    expect(await vault.tokenConfigured()).to.equal(true);
    expect(await vault.token()).to.equal(await token.getAddress());
    expect(await vault.segmentBudgetsConfigured()).to.equal(false);
    expect(await vault.pendingReserved()).to.equal(0n);
    expect(await token.totalSupply()).to.equal(ethers.parseEther("100000000"));
    expect(await token.balanceOf(personalAllocationRecipient.address)).to.equal(ethers.parseEther("100000"));
    expect(await token.balanceOf(founderOwner.address)).to.equal(0n);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(ethers.parseEther("99900000"));

    // The owner and personal allocation recipient are separate constructor inputs.
    // The deployment runbook must not silently assume they are the same EOA.
    // Budget configuration is intentionally omitted: no allocation split has been approved.
  });
});
