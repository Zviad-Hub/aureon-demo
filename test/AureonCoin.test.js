const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonCoin (AUC) — template verification", function () {
  const parse = ethers.parseEther;

  async function deploy(initialSupply, maximumSupply) {
    const [deployer] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("AureonCoin");
    const token = await Token.deploy(initialSupply, maximumSupply);
    await token.waitForDeployment();
    return { token, deployer };
  }

  it("uses the expected token name, ticker and 18 decimals", async function () {
    const { token } = await deploy(parse("100"), parse("1000"));
    expect(await token.name()).to.equal("Aureon Coin");
    expect(await token.symbol()).to.equal("AUC");
    expect(await token.decimals()).to.equal(18);
  });

  it("mints only the configured initial supply to the deployer", async function () {
    const { token, deployer } = await deploy(parse("100"), parse("1000"));
    expect(await token.totalSupply()).to.equal(parse("100"));
    expect(await token.balanceOf(deployer.address)).to.equal(parse("100"));
  });

  it("rejects an initial supply greater than the cap", async function () {
    const Token = await ethers.getContractFactory("AureonCoin");
    await expect(
      Token.deploy(parse("1001"), parse("1000"))
    ).to.be.revertedWithCustomError(Token, "InitialSupplyExceedsCap");
  });

  it("never exceeds the configured cap during ordinary transfers", async function () {
    const [deployer, recipient] = await ethers.getSigners();
    const { token } = await deploy(parse("1000"), parse("1000"));
    await token.transfer(recipient.address, parse("250"));
    expect(await token.totalSupply()).to.equal(parse("1000"));
    expect(await token.balanceOf(recipient.address)).to.equal(parse("250"));
    expect(await token.balanceOf(deployer.address)).to.equal(parse("750"));
  });

  it("supports standard ERC-20 transfers and emits Transfer", async function () {
    const [deployer, recipient] = await ethers.getSigners();
    const { token } = await deploy(parse("50"), parse("100"));
    await expect(token.transfer(recipient.address, parse("10")))
      .to.emit(token, "Transfer")
      .withArgs(deployer.address, recipient.address, parse("10"));
    expect(await token.balanceOf(recipient.address)).to.equal(parse("10"));
  });

  it("does not expose an unrestricted mint function", async function () {
    const { token } = await deploy(parse("10"), parse("100"));
    expect(token.interface.getFunction("mint")).to.equal(null);
  });
});
