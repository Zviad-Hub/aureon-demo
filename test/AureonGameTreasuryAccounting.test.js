const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON Game Treasury accounting primitives", function () {
  async function deployHarness() {
    const Factory = await ethers.getContractFactory("AureonGameTreasuryAccountingHarness");
    const harness = await Factory.deploy();
    await harness.waitForDeployment();
    return harness;
  }

  it("subtracts every protected commitment from the actual Game Treasury balance", async function () {
    const h = await deployHarness();
    expect(await h.availableBalance(1000, 100, 200, 50, 25)).to.equal(625);
  });

  it("saturates at zero when commitments exhaust or exceed the balance", async function () {
    const h = await deployHarness();
    expect(await h.availableBalance(100, 40, 30, 20, 10)).to.equal(0);
    expect(await h.availableBalance(100, 101, 0, 0, 0)).to.equal(0);
    expect(await h.availableBalance(100, 20, 200, 0, 0)).to.equal(0);
  });

  it("validates a positive exposure that fits the available balance", async function () {
    const h = await deployHarness();
    await expect(h.validateExposure(625, 1000, 100, 200, 50, 25)).to.not.be.reverted;
  });

  it("rejects zero exposure and any amount above available balance", async function () {
    const h = await deployHarness();
    await expect(h.validateExposure(0, 1000, 0, 0, 0, 0))
      .to.be.revertedWithCustomError(h, "ZeroExposure");
    await expect(h.validateExposure(626, 1000, 100, 200, 50, 25))
      .to.be.revertedWithCustomError(h, "ExposureExceedsAvailable")
      .withArgs(626, 625);
  });

  it("moves the exact finalized payable from open exposure into outstanding obligations", async function () {
    const h = await deployHarness();
    const [newExposure, newObligations] = await h.moveToObligation(900, 70, 300, 225);
    expect(newExposure).to.equal(600);
    expect(newObligations).to.equal(295);
  });

  it("releases unused exposure on a zero-payable result without creating an obligation", async function () {
    const h = await deployHarness();
    const [newExposure, newObligations] = await h.moveToObligation(900, 70, 300, 0);
    expect(newExposure).to.equal(600);
    expect(newObligations).to.equal(70);
  });

  it("rejects missing reservation and payable amounts above the reserved maximum", async function () {
    const h = await deployHarness();
    await expect(h.moveToObligation(299, 70, 300, 1))
      .to.be.revertedWithCustomError(h, "ReservedExposureTooSmall")
      .withArgs(299, 300);
    await expect(h.moveToObligation(900, 70, 300, 301))
      .to.be.revertedWithCustomError(h, "PayableExceedsExposure")
      .withArgs(301, 300);
  });

  it("uses checked arithmetic when adding a new outstanding obligation", async function () {
    const h = await deployHarness();
    const max = ethers.MaxUint256;
    await expect(h.moveToObligation(10, max, 10, 1)).to.be.reverted;
  });

  it("preserves the available-balance formula across a deterministic range of accounting states", async function () {
    const h = await deployHarness();
    for (let i = 1n; i <= 40n; i++) {
      const game = i * 137n;
      const exposure = (i * 29n) % 211n;
      const obligations = (i * 43n) % 307n;
      const buffer = (i * 17n) % 89n;
      const pending = (i * 31n) % 113n;
      const expected = game > exposure + obligations + buffer + pending
        ? game - exposure - obligations - buffer - pending
        : 0n;
      expect(await h.availableBalance(game, exposure, obligations, buffer, pending))
        .to.equal(expected);
    }
  });

  it("never increases available balance when any protected commitment increases", async function () {
    const h = await deployHarness();
    for (let i = 1n; i <= 30n; i++) {
      const game = 10000n + i * 100n;
      const r = i * 7n;
      const o = i * 11n;
      const b = i * 3n;
      const p = i * 5n;
      const base = await h.availableBalance(game, r, o, b, p);
      expect(await h.availableBalance(game, r + 1n, o, b, p)).to.be.lte(base);
      expect(await h.availableBalance(game, r, o + 1n, b, p)).to.be.lte(base);
      expect(await h.availableBalance(game, r, o, b + 1n, p)).to.be.lte(base);
      expect(await h.availableBalance(game, r, o, b, p + 1n)).to.be.lte(base);
    }
  });

  it("subtracts player principal as a distinct protected liability", async function () {
    const h = await deployHarness();
    expect(await h.availableBalanceWithPrincipal(1000, 100, 200, 150, 50, 25)).to.equal(475);
    // Legacy formula remains unchanged when no principal-liability term is supplied.
    expect(await h.availableBalance(1000, 100, 200, 50, 25)).to.equal(625);
  });

  it("saturates at zero when player principal exhausts the remaining balance", async function () {
    const h = await deployHarness();
    expect(await h.availableBalanceWithPrincipal(100, 20, 10, 70, 0, 0)).to.equal(0);
    expect(await h.availableBalanceWithPrincipal(100, 20, 10, 69, 0, 0)).to.equal(1);
  });

  it("rejects exposure that would consume protected player principal", async function () {
    const h = await deployHarness();
    await expect(h.validateExposureWithPrincipal(476, 1000, 100, 200, 150, 50, 25))
      .to.be.revertedWithCustomError(h, "ExposureExceedsAvailable")
      .withArgs(476, 475);
    await expect(h.validateExposureWithPrincipal(475, 1000, 100, 200, 150, 50, 25))
      .to.not.be.reverted;
  });

  it("never increases spendable balance when principal liability increases", async function () {
    const h = await deployHarness();
    for (let i = 0n; i < 30n; i++) {
      const game = 5000n + i * 100n;
      const exposure = i * 7n;
      const obligations = i * 11n;
      const principal = i * 13n;
      const buffer = i * 3n;
      const pending = i * 5n;
      const base = await h.availableBalanceWithPrincipal(game, exposure, obligations, principal, buffer, pending);
      expect(await h.availableBalanceWithPrincipal(game, exposure, obligations, principal + 1n, buffer, pending))
        .to.be.lte(base);
    }
  });

});
