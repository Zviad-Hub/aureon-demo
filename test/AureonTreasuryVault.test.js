const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonTreasuryVault", function () {
  const parse = ethers.parseEther;

  async function deployRecipient() {
    const Mock = await ethers.getContractFactory("MockSegmentRecipient");
    const recipient = await Mock.deploy();
    await recipient.waitForDeployment();
    return recipient;
  }

  async function setup() {
    const [owner, personal, outsider] = await ethers.getSigners();
    const game = await deployRecipient();
    const protection = await deployRecipient();
    const jackpot = await deployRecipient();
    const company = await deployRecipient();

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
    return { owner, personal, outsider, game, protection, jackpot, company, vault, token };
  }

  it("receives the fixed reserve and configures the token only once", async function () {
    const { vault, token } = await setup();
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99900000"));
    await expect(vault.configureToken(await token.getAddress()))
      .to.be.revertedWithCustomError(vault, "TokenAlreadyConfigured");
  });

  it("rejects ordinary execution before 48 hours and allows it after", async function () {
    const { vault, token, game } = await setup();
    await vault.requestTransfer(0, parse("1000"), false);

    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "DelayNotElapsed");

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    await vault.executeRequest(1);
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("1000"));
  });

  it("allows emergency release only to Game Treasury and caps it at 1,000,000 AUC", async function () {
    const { vault, game, token } = await setup();

    await expect(vault.requestTransfer(1, parse("1"), true))
      .to.be.revertedWithCustomError(vault, "EmergencyOnlyForGame");

    await expect(vault.requestTransfer(0, parse("1000001"), true))
      .to.be.revertedWithCustomError(vault, "EmergencyLimitExceeded");

    await vault.requestTransfer(0, parse("1000000"), true);
    await ethers.provider.send("evm_increaseTime", [10 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.executeRequest(1);

    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("1000000"));
  });

  it("allows the owner to cancel a request and prevents execution", async function () {
    const { vault } = await setup();
    await vault.requestTransfer(2, parse("500"), false);
    await vault.cancelRequest(1);

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "RequestAlreadyFinal");
  });

  it("reserves pending amounts so multiple requests cannot overbook the Vault", async function () {
    const { vault } = await setup();

    await vault.requestTransfer(0, parse("80000000"), false);
    await expect(vault.requestTransfer(1, parse("20000000"), false))
      .to.be.revertedWithCustomError(vault, "InsufficientVaultBalance");

    expect(await vault.pendingReserved()).to.equal(parse("80000000"));

    await vault.cancelRequest(1);
    expect(await vault.pendingReserved()).to.equal(0n);

    await vault.requestTransfer(1, parse("20000000"), false);
    expect(await vault.pendingReserved()).to.equal(parse("20000000"));
  });

  it("pauses execution without changing token balances", async function () {
    const { vault, token } = await setup();
    await vault.requestTransfer(0, parse("10"), true);
    await ethers.provider.send("evm_increaseTime", [10 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.emergencyPause();

    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "VaultPaused");
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99900000"));
  });

  it("does not allow non-owners to create or cancel requests", async function () {
    const { vault, outsider } = await setup();
    await expect(vault.connect(outsider).requestTransfer(0, parse("1"), false))
      .to.be.reverted;
    await vault.requestTransfer(0, parse("1"), false);
    await expect(vault.connect(outsider).cancelRequest(1)).to.be.reverted;
  });


  it("blocks new requests while paused and allows requests again only after owner resumes", async function () {
    const { vault } = await setup();
    await vault.emergencyPause();

    await expect(vault.requestTransfer(0, parse("1"), false))
      .to.be.revertedWithCustomError(vault, "VaultPaused");

    await vault.resumeAfterReview();
    await vault.requestTransfer(0, parse("1"), false);
    expect(await vault.pendingReserved()).to.equal(parse("1"));
  });

  it("releases pending reservation exactly once after execution", async function () {
    const { vault } = await setup();
    await vault.requestTransfer(0, parse("250"), false);
    expect(await vault.pendingReserved()).to.equal(parse("250"));

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.executeRequest(1);

    expect(await vault.pendingReserved()).to.equal(0n);
    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "RequestAlreadyFinal");
    expect(await vault.pendingReserved()).to.equal(0n);
  });

  it("prevents ownership renunciation", async function () {
    const { vault, owner } = await setup();
    await expect(vault.renounceOwnership())
      .to.be.revertedWithCustomError(vault, "RenounceDisabled");
    expect(await vault.owner()).to.equal(owner.address);
  });

  it("rejects duplicate segment recipient addresses", async function () {
    const [owner, personal] = await ethers.getSigners();
    const game = await deployRecipient();
    const jackpot = await deployRecipient();
    const company = await deployRecipient();
    const Vault = await ethers.getContractFactory("AureonTreasuryVault");

    await expect(Vault.deploy(
      owner.address,
      await game.getAddress(),
      await game.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    )).to.be.revertedWithCustomError(Vault, "DuplicateRecipient");
  });

  it("rejects an externally owned account as a segment recipient", async function () {
    const [owner, eoa, p, j, c] = await ethers.getSigners();
    const protection = await deployRecipient();
    const jackpot = await deployRecipient();
    const company = await deployRecipient();
    const Vault = await ethers.getContractFactory("AureonTreasuryVault");

    await expect(Vault.deploy(
      owner.address,
      eoa.address,
      await protection.getAddress(),
      await jackpot.getAddress(),
      await company.getAddress()
    )).to.be.revertedWithCustomError(Vault, "InvalidRecipientContract");
  });
});
