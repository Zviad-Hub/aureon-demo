const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonToken fixed supply", function () {
  async function deployTreasuryRecipient() {
    const Mock = await ethers.getContractFactory("MockSegmentRecipient");
    const recipient = await Mock.deploy();
    await recipient.waitForDeployment();
    return recipient;
  }

  it("mints exactly 100,000 AUC to the personal wallet and 99,900,000 to the Vault contract", async function () {
    const [owner, personal] = await ethers.getSigners();
    const vault = await deployTreasuryRecipient();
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
  });

  it("rejects zero and identical allocation addresses", async function () {
    const [owner, personal] = await ethers.getSigners();
    const vault = await deployTreasuryRecipient();
    const Token = await ethers.getContractFactory("AureonToken");

    await expect(Token.deploy(ethers.ZeroAddress, await vault.getAddress()))
      .to.be.revertedWithCustomError(Token, "InvalidAddress");
    await expect(Token.deploy(personal.address, personal.address))
      .to.be.revertedWithCustomError(Token, "AddressesMustDiffer");
    await expect(Token.deploy(personal.address, owner.address))
      .to.be.revertedWithCustomError(Token, "InvalidTreasuryVault");
  });

  it("has no public mint function", async function () {
    const [personal] = await ethers.getSigners();
    const vault = await deployTreasuryRecipient();
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    expect(token.interface.getFunction("mint")).to.equal(null);
  });
});
