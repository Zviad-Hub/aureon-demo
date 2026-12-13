const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonTreasuryVault", function () {
  const parse = ethers.parseEther;

  async function setup() {
    const [owner, personal, game, protection, jackpot, company, outsider] =
      await ethers.getSigners();

    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(
      owner.address,
      game.address,
      protection.address,
      jackpot.address,
      company.address
    );
    await vault.waitForDeployment();

    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await vault.configureToken(await token.getAddress());
    return { owner, personal, game, protection, jackpot, company, outsider, vault, token };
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
    expect(await token.balanceOf(game.address)).to.equal(parse("1000"));
  });

  it("allows emergency release only to Game Treasury and caps it at 1,000,000 AUC", async function () {
    const { vault, game } = await setup();

    await expect(vault.requestTransfer(1, parse("1"), true))
      .to.be.revertedWithCustomError(vault, "EmergencyOnlyForGame");

    await expect(vault.requestTransfer(0, parse("1000001"), true))
      .to.be.revertedWithCustomError(vault, "EmergencyLimitExceeded");

    await vault.requestTransfer(0, parse("1000000"), true);
    await ethers.provider.send("evm_increaseTime", [10 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.executeRequest(1);

    expect(await (await ethers.getContractAt("AureonToken", await vault.token())).balanceOf(game.address))
      .to.equal(parse("1000000"));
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

  it("rejects duplicate segment recipient addresses", async function () {
    const [owner, same, p, j, c] = await ethers.getSigners();
    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    await expect(Vault.deploy(owner.address, same.address, same.address, j.address, c.address))
      .to.be.revertedWithCustomError(Vault, "DuplicateRecipient");
  });
});
