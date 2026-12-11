const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonCoin (AUC) — capped controlled issuance", function () {
  const parse = ethers.parseEther;
  const INITIAL = parse("100000");
  const CAP = parse("100000000");

  async function deploy() {
    const [owner, treasury, recipient, other] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("AureonCoin");
    const token = await Token.deploy(owner.address, treasury.address);
    await token.waitForDeployment();
    return { token, owner, treasury, recipient, other };
  }

  it("uses the expected token name, ticker and 18 decimals", async function () {
    const { token } = await deploy();
    expect(await token.name()).to.equal("Aureon Coin");
    expect(await token.symbol()).to.equal("AUC");
    expect(await token.decimals()).to.equal(18);
  });

  it("sets the agreed immutable initial supply and hard cap", async function () {
    const { token } = await deploy();
    expect(await token.INITIAL_SUPPLY()).to.equal(INITIAL);
    expect(await token.MAX_SUPPLY()).to.equal(CAP);
    expect(await token.cap()).to.equal(CAP);
    expect(await token.totalSupply()).to.equal(INITIAL);
  });

  it("mints the initial 100,000 AUC only to the designated treasury", async function () {
    const { token, treasury, owner } = await deploy();
    expect(await token.balanceOf(treasury.address)).to.equal(INITIAL);
    expect(await token.balanceOf(owner.address)).to.equal(0n);
  });

  it("allows the owner to issue additional tokens within the cap", async function () {
    const { token, owner, recipient } = await deploy();
    await expect(token.connect(owner).mint(recipient.address, parse("250")))
      .to.emit(token, "Transfer")
      .withArgs(ethers.ZeroAddress, recipient.address, parse("250"));
    expect(await token.totalSupply()).to.equal(INITIAL + parse("250"));
    expect(await token.balanceOf(recipient.address)).to.equal(parse("250"));
  });

  it("rejects minting by an account other than the owner", async function () {
    const { token, other, recipient } = await deploy();
    await expect(token.connect(other).mint(recipient.address, parse("1")))
      .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
      .withArgs(other.address);
  });

  it("never allows total supply to exceed the 100 million AUC cap", async function () {
    const { token, owner, recipient } = await deploy();
    const remaining = CAP - INITIAL;
    await token.connect(owner).mint(recipient.address, remaining);
    expect(await token.totalSupply()).to.equal(CAP);
    await expect(token.connect(owner).mint(recipient.address, 1n))
      .to.be.revertedWithCustomError(token, "ERC20ExceededCap");
    expect(await token.totalSupply()).to.equal(CAP);
  });

  it("uses two-step ownership transfer", async function () {
    const { token, owner, other, recipient } = await deploy();
    await token.connect(owner).transferOwnership(other.address);
    expect(await token.owner()).to.equal(owner.address);
    expect(await token.pendingOwner()).to.equal(other.address);
    await token.connect(other).acceptOwnership();
    expect(await token.owner()).to.equal(other.address);
    await expect(token.connect(other).mint(recipient.address, parse("1"))).to.emit(token, "Transfer");
  });

  it("supports standard ERC-20 transfers and emits Transfer", async function () {
    const { token, treasury, recipient } = await deploy();
    await expect(token.connect(treasury).transfer(recipient.address, parse("10")))
      .to.emit(token, "Transfer")
      .withArgs(treasury.address, recipient.address, parse("10"));
    expect(await token.balanceOf(recipient.address)).to.equal(parse("10"));
  });

  it("does not expose pause, blacklist, tax, or upgrade entry points", async function () {
    const { token } = await deploy();
    for (const fn of ["pause", "blacklist", "setTax", "upgradeTo", "upgradeToAndCall"]) {
      expect(token.interface.getFunction(fn)).to.equal(null);
    }
  });

  it("rejects a zero-address treasury at deployment", async function () {
    const [owner] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("AureonCoin");
    await expect(Token.deploy(owner.address, ethers.ZeroAddress))
      .to.be.revertedWithCustomError(Token, "ERC20InvalidReceiver")
      .withArgs(ethers.ZeroAddress);
  });

  it("rejects a zero-address initial owner at deployment", async function () {
    const [, treasury] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("AureonCoin");
    await expect(Token.deploy(ethers.ZeroAddress, treasury.address))
      .to.be.revertedWithCustomError(Token, "OwnableInvalidOwner")
      .withArgs(ethers.ZeroAddress);
  });

  it("rejects minting to the zero address", async function () {
    const { token, owner } = await deploy();
    await expect(token.connect(owner).mint(ethers.ZeroAddress, parse("1")))
      .to.be.revertedWithCustomError(token, "ERC20InvalidReceiver")
      .withArgs(ethers.ZeroAddress);
  });

});
