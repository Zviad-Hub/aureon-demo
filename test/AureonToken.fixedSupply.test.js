const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonToken fixed supply", function () {
  async function deployVault(owner) {
    const Mock = await ethers.getContractFactory("MockSegmentRecipient");
    const recipients = [];
    for (let i = 0; i < 4; i++) {
      const recipient = await Mock.deploy();
      await recipient.waitForDeployment();
      recipients.push(await recipient.getAddress());
    }
    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(owner, ...recipients);
    await vault.waitForDeployment();
    return { vault, recipients };
  }

  it("mints exactly 100,000 AUC to the personal wallet and 99,900,000 to the Vault contract", async function () {
    const [owner, personal] = await ethers.getSigners();
    const { vault, recipients } = await deployVault(owner.address);
    const vaultAddress = await vault.getAddress();
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, vaultAddress);
    await token.waitForDeployment();

    expect(await token.name()).to.equal("AUREON");
    expect(await token.symbol()).to.equal("AUC");
    expect(await token.decimals()).to.equal(18);
    expect(await token.totalSupply()).to.equal(ethers.parseEther("100000000"));
    expect(await token.balanceOf(personal.address)).to.equal(ethers.parseEther("100000"));
    expect(await token.balanceOf(vaultAddress)).to.equal(ethers.parseEther("99900000"));
    expect(await token.balanceOf(owner.address)).to.equal(0n);
    for (const recipient of recipients) {
      expect(await token.isVaultSegmentRecipient(recipient)).to.equal(true);
    }
    expect(await token.treasuryVault()).to.equal(vaultAddress);
  });

  it("rejects zero and identical allocation addresses", async function () {
    const [owner, personal] = await ethers.getSigners();
    const { vault } = await deployVault(owner.address);
    const Token = await ethers.getContractFactory("AureonToken");

    await expect(Token.deploy(ethers.ZeroAddress, await vault.getAddress()))
      .to.be.revertedWithCustomError(Token, "InvalidAddress");
    await expect(Token.deploy(personal.address, personal.address))
      .to.be.revertedWithCustomError(Token, "AddressesMustDiffer");
    await expect(Token.deploy(personal.address, owner.address))
      .to.be.revertedWithCustomError(Token, "InvalidTreasuryVault");
  });

  it("rejects a contract that does not expose four valid Vault segment recipients", async function () {
    const [personal] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory("MockSegmentRecipient");
    const fakeVault = await Mock.deploy();
    await fakeVault.waitForDeployment();
    const Token = await ethers.getContractFactory("AureonToken");

    await expect(Token.deploy(personal.address, await fakeVault.getAddress()))
      .to.be.revertedWithCustomError(Token, "InvalidTreasuryVault");
  });

  it("blocks direct and allowance-based transfers to every protected segment", async function () {
    const [owner, personal, spender] = await ethers.getSigners();
    const { vault, recipients } = await deployVault(owner.address);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await token.connect(personal).approve(spender.address, ethers.parseEther("10"));
    for (const recipient of recipients) {
      await expect(token.connect(personal).transfer(recipient, 1n))
        .to.be.revertedWithCustomError(token, "DirectSegmentTransferDisabled");
      await expect(token.connect(spender).transferFrom(personal.address, recipient, 1n))
        .to.be.revertedWithCustomError(token, "DirectSegmentTransferDisabled");
    }

    expect(await token.allowance(personal.address, spender.address)).to.equal(ethers.parseEther("10"));
    expect(await token.balanceOf(personal.address)).to.equal(ethers.parseEther("100000"));
    expect(await token.balanceOf(await vault.getAddress())).to.equal(ethers.parseEther("99900000"));
    for (const recipient of recipients) {
      expect(await token.balanceOf(recipient)).to.equal(0n);
    }
  });

  it("has no public mint function", async function () {
    const [owner, personal] = await ethers.getSigners();
    const { vault } = await deployVault(owner.address);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    expect(token.interface.getFunction("mint")).to.equal(null);
  });
});
