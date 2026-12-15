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

  async function deploySegments(owner) {
    return {
      game: await deploy("AureonGameTreasury", owner),
      protection: await deploy("AureonPlayerProtectionReserve", owner),
      jackpot: await deploy("AureonJackpotTreasury", owner),
      company: await deploy("AureonCompanyTreasury", owner)
    };
  }

  async function deployVault(owner, segments) {
    const Vault = await ethers.getContractFactory("AureonTreasuryVault");
    const vault = await Vault.deploy(
      owner,
      await segments.game.getAddress(),
      await segments.protection.getAddress(),
      await segments.jackpot.getAddress(),
      await segments.company.getAddress()
    );
    await vault.waitForDeployment();
    return vault;
  }

  it("wires four independent segment contracts and keeps their AUC balances isolated", async function () {
    const [owner, personal] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const vault = await deployVault(owner.address, segments);

    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await vault.configureToken(await token.getAddress());
    for (const segment of Object.values(segments)) {
      await segment.configureVault(await vault.getAddress());
      await segment.configureToken(await token.getAddress());
      expect(await segment.vault()).to.equal(await vault.getAddress());
    }
    await vault.configureSegmentBudgets([
      parse("60000000"),
      parse("20000000"),
      parse("10000000"),
      parse("9900000")
    ]);

    const amounts = ["100", "200", "300", "400"];
    const ordered = [segments.game, segments.protection, segments.jackpot, segments.company];
    for (let i = 0; i < ordered.length; i++) {
      await vault.requestTransfer(i, parse(amounts[i]), false);
      await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
      await ethers.provider.send("evm_mine", []);
      await vault.executeRequest(i + 1);
    }

    expect(await segments.game.segmentBalance()).to.equal(parse("100"));
    expect(await segments.protection.segmentBalance()).to.equal(parse("200"));
    expect(await segments.jackpot.segmentBalance()).to.equal(parse("300"));
    expect(await segments.company.segmentBalance()).to.equal(parse("400"));
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99899000"));
  });

  it("rejects a Vault that does not register this contract in its designated segment slot", async function () {
    const [owner] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const swapped = {
      game: segments.protection,
      protection: segments.game,
      jackpot: segments.jackpot,
      company: segments.company
    };
    const wrongVault = await deployVault(owner.address, swapped);

    await expect(segments.game.configureVault(await wrongVault.getAddress()))
      .to.be.revertedWithCustomError(segments.game, "InvalidVault");
    expect(await segments.game.vaultConfigured()).to.equal(false);
  });

  it("rejects a segment token that differs from the Vault's configured token", async function () {
    const [owner, personal] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const vault = await deployVault(owner.address, segments);
    const Token = await ethers.getContractFactory("AureonToken");
    const vaultToken = await Token.deploy(personal.address, await vault.getAddress());
    const wrongToken = await Token.deploy(personal.address, await vault.getAddress());
    await vaultToken.waitForDeployment();
    await wrongToken.waitForDeployment();
    await vault.configureToken(await vaultToken.getAddress());

    await segments.game.configureToken(await wrongToken.getAddress());
    await expect(segments.game.configureVault(await vault.getAddress()))
      .to.be.revertedWithCustomError(segments.game, "InvalidVault");
    expect(await segments.game.vaultConfigured()).to.equal(false);

    await segments.protection.configureVault(await vault.getAddress());
    await expect(segments.protection.configureToken(await wrongToken.getAddress()))
      .to.be.revertedWithCustomError(segments.protection, "InvalidVault");
    expect(await segments.protection.tokenConfigured()).to.equal(false);
  });

  it("rejects direct transfers to protected segments unless the Vault is the sender", async function () {
    const [owner, personal] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const vault = await deployVault(owner.address, segments);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await expect(token.connect(personal).transfer(await segments.protection.getAddress(), parse("1")))
      .to.be.revertedWithCustomError(token, "DirectSegmentTransferDisabled");

    await vault.configureToken(await token.getAddress());
    for (const segment of Object.values(segments)) {
      await segment.configureVault(await vault.getAddress());
      await segment.configureToken(await token.getAddress());
    }
    await vault.configureSegmentBudgets([0, parse("10"), 0, 0]);
    await vault.requestTransfer(1, parse("1"), false);
    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);
    await vault.executeRequest(1);

    expect(await segments.protection.segmentBalance()).to.equal(parse("1"));
  });

  it("blocks allowance-based transferFrom bypasses into protected segments", async function () {
    const [owner, personal, spender] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const vault = await deployVault(owner.address, segments);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();

    await token.connect(personal).approve(spender.address, parse("5"));
    await expect(
      token.connect(spender).transferFrom(
        personal.address,
        await segments.protection.getAddress(),
        parse("5")
      )
    ).to.be.revertedWithCustomError(token, "DirectSegmentTransferDisabled");

    expect(await token.balanceOf(personal.address)).to.equal(parse("100000"));
    expect(await token.balanceOf(await segments.protection.getAddress())).to.equal(0);
  });

  it("allows only Vault-funded liabilities and bound-wallet claims, with no sweep or arbitrary outbound entrypoint", async function () {
    const [owner] = await ethers.getSigners();
    const reserve = await deploy("AureonPlayerProtectionReserve", owner.address);
    const forbiddenFunctions = [
      "withdraw",
      "withdraw",
      "sweep",
      "rescueTokens",
      "transferToVault",
      "releaseToVault",
      "payPlayer",
      "transfer",
      "transferTo"
    ];

    for (const functionName of forbiddenFunctions) {
      expect(
        reserve.interface.fragments.some(
          (fragment) => fragment.type === "function" && fragment.name === functionName
        )
      ).to.equal(false);
    }
    await expect(reserve.releaseDisabled())
      .to.be.revertedWithCustomError(reserve, "DirectReleaseDisabled");
  });

  it("locks segment configuration to the owner and rejects reconfiguration", async function () {
    const [owner, other, personal] = await ethers.getSigners();
    const segments = await deploySegments(owner.address);
    const vault = await deployVault(owner.address, segments);
    const Token = await ethers.getContractFactory("AureonToken");
    const token = await Token.deploy(personal.address, await vault.getAddress());
    await token.waitForDeployment();
    await vault.configureToken(await token.getAddress());

    await expect(segments.protection.connect(other).configureToken(await token.getAddress()))
      .to.be.revertedWithCustomError(segments.protection, "OwnableUnauthorizedAccount");

    await segments.protection.configureToken(await token.getAddress());
    await expect(segments.protection.configureToken(await token.getAddress()))
      .to.be.revertedWithCustomError(segments.protection, "AlreadyConfigured");

    await expect(segments.protection.configureVault(await token.getAddress()))
      .to.be.revertedWithCustomError(segments.protection, "InvalidVault");

    await segments.protection.configureVault(await vault.getAddress());
    expect(await segments.protection.vault()).to.equal(await vault.getAddress());
    await expect(segments.protection.configureVault(await vault.getAddress()))
      .to.be.revertedWithCustomError(segments.protection, "AlreadyConfigured");

    await expect(segments.protection.releaseDisabled())
      .to.be.revertedWithCustomError(segments.protection, "DirectReleaseDisabled");
    await expect(segments.protection.renounceOwnership())
      .to.be.revertedWithCustomError(segments.protection, "DirectReleaseDisabled");
  });
});
