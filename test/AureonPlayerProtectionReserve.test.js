const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonPlayerProtectionReserve", function () {
  let owner, player, other, reserve, vault, token;
  const claimId = ethers.id("claim-001");
  const playerRef = ethers.id("opaque-player-001");
  const roundId = ethers.id("round-001");
  const rulesVersion = ethers.id("rules-v1");
  const amount = ethers.parseEther("25");

  async function fundClaim(id = claimId, wallet = player.address, value = amount) {
    return vault.record(
      await reserve.getAddress(), id, playerRef, wallet, value, roundId, rulesVersion
    );
  }

  beforeEach(async function () {
    [owner, player, other] = await ethers.getSigners();
    const RF = await ethers.getContractFactory("AureonPlayerProtectionReserve");
    reserve = await RF.deploy(owner.address);
    await reserve.waitForDeployment();

    const TF = await ethers.getContractFactory("MockAureonClaimToken");
    token = await TF.deploy();
    await token.waitForDeployment();

    const VF = await ethers.getContractFactory("MockAureonVaultForReserve");
    vault = await VF.deploy(await reserve.getAddress());
    await vault.waitForDeployment();
    await vault.setToken(await token.getAddress());

    await reserve.configureVault(await vault.getAddress());
    await reserve.configureToken(await token.getAddress());
  });

  it("records a unique gross liability only from the fixed Vault when fully backed", async function () {
    await token.mint(await reserve.getAddress(), amount);
    await expect(fundClaim()).to.emit(reserve, "ClaimFunded").withArgs(
      claimId, roundId, playerRef, player.address, rulesVersion, amount
    );
    const c = await reserve.claims(claimId);
    expect(c.playerRef).to.equal(playerRef);
    expect(c.boundWallet).to.equal(player.address);
    expect(c.grossFunded).to.equal(amount);
    expect(c.paid).to.equal(0);
    expect(c.claimed).to.equal(false);
    expect(await reserve.totalFunded()).to.equal(amount);
    expect(await reserve.totalUnpaidLiability()).to.equal(amount);
  });

  it("rejects direct funding calls that bypass the configured Vault", async function () {
    await expect(reserve.connect(owner).recordFundedClaim(
      claimId, playerRef, player.address, amount, roundId, rulesVersion
    )).to.be.revertedWithCustomError(reserve, "OnlyVault");
  });

  it("rejects a claim record that is not backed by the reserve token balance", async function () {
    await expect(fundClaim()).to.be.revertedWithCustomError(reserve, "InsufficientReserveBacking");
    expect(await reserve.totalUnpaidLiability()).to.equal(0);
  });

  it("rejects duplicate IDs and malformed claim terms", async function () {
    await token.mint(await reserve.getAddress(), amount * 2n);
    await fundClaim();
    await expect(fundClaim()).to.be.revertedWithCustomError(reserve, "DuplicateClaim");
    await expect(vault.record(
      await reserve.getAddress(), ethers.ZeroHash, playerRef, player.address, amount, roundId, rulesVersion
    )).to.be.revertedWithCustomError(reserve, "InvalidClaim");
  });

  it("pays the exact full amount only to the wallet frozen in the claim", async function () {
    await token.mint(await reserve.getAddress(), amount);
    await fundClaim();
    await expect(reserve.connect(other).claim(claimId))
      .to.be.revertedWithCustomError(reserve, "WrongClaimant");

    const playerBefore = await token.balanceOf(player.address);
    await expect(reserve.connect(player).claim(claimId))
      .to.emit(reserve, "PlayerClaimPaid").withArgs(claimId, player.address, amount);
    expect((await token.balanceOf(player.address)) - playerBefore).to.equal(amount);
    expect(await token.balanceOf(await reserve.getAddress())).to.equal(0);
    const c = await reserve.claims(claimId);
    expect(c.claimed).to.equal(true);
    expect(c.paid).to.equal(amount);
    expect(await reserve.totalClaimed()).to.equal(amount);
    expect(await reserve.totalUnpaidLiability()).to.equal(0);
  });

  it("reverts a fee-on-transfer claim and preserves the full unpaid liability", async function () {
    await token.mint(await reserve.getAddress(), amount);
    await fundClaim();
    await token.setFeeBps(100);

    await expect(reserve.connect(player).claim(claimId))
      .to.be.revertedWithCustomError(reserve, "UnexpectedTokenDelta");

    const c = await reserve.claims(claimId);
    expect(c.claimed).to.equal(false);
    expect(c.paid).to.equal(0);
    expect(await reserve.totalClaimed()).to.equal(0);
    expect(await reserve.totalUnpaidLiability()).to.equal(amount);
    expect(await token.balanceOf(await reserve.getAddress())).to.equal(amount);
    expect(await token.balanceOf(player.address)).to.equal(0);
  });

  it("prevents replay and does not allow an owner to redirect or sweep a claim", async function () {
    await token.mint(await reserve.getAddress(), amount);
    await fundClaim();
    await reserve.connect(player).claim(claimId);
    await expect(reserve.connect(player).claim(claimId))
      .to.be.revertedWithCustomError(reserve, "AlreadyClaimed");
    await expect(reserve.releaseDisabled()).to.be.revertedWithCustomError(reserve, "DirectReleaseDisabled");
  });

  it("keeps independent claims fully collateralized and payable in either order", async function () {
    const secondId = ethers.id("claim-002");
    await token.mint(await reserve.getAddress(), amount * 2n);
    await fundClaim(claimId, player.address, amount);
    await fundClaim(secondId, other.address, amount);
    expect(await reserve.totalUnpaidLiability()).to.equal(amount * 2n);
    await reserve.connect(other).claim(secondId);
    expect(await reserve.totalUnpaidLiability()).to.equal(amount);
    await reserve.connect(player).claim(claimId);
    expect(await reserve.totalUnpaidLiability()).to.equal(0);
    expect(await reserve.totalClaimed()).to.equal(amount * 2n);
  });
});
