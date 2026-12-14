const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON Game Round Ledger library", function () {
  async function setup() {
    const [owner] = await ethers.getSigners();
    const F = await ethers.getContractFactory("AureonGameRoundLedgerHarness");
    const h = await F.deploy(); await h.waitForDeployment();
    await h.setFundingContext(1000, 50, 25);
    return { h, owner };
  }
  const id = n => ethers.id("round-" + n);
  const player = ethers.id("player-1");
  const rules = ethers.id("rules-v1");

  it("reserves exposure and prevents concurrent overbooking", async function () {
    const {h, owner}=await setup();
    await h.open(id(1), player, owner.address, rules, 600);
    expect(await h.availableBalance()).to.equal(325);
    await expect(h.open(id(2), player, owner.address, rules, 326))
      .to.be.revertedWithCustomError(h, "ExposureUnavailable").withArgs(326,325);
  });
  it("moves maximum exposure to the exact obligation on finalization", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,rules,600); await h.confirmStake(id(1)); await h.finalize(id(1),425);
    const [r,o]=await h.totals(); expect(r).to.equal(0); expect(o).to.equal(425);
    const round=await h.getRound(id(1)); expect(round.payableAmount).to.equal(425); expect(round.status).to.equal(3);
  });
  it("releases exposure for a zero-payable loss without creating obligation", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,rules,600); await h.confirmStake(id(1)); await h.finalize(id(1),0);
    const [r,o]=await h.totals(); expect(r).to.equal(0); expect(o).to.equal(0);
    expect((await h.getRound(id(1))).status).to.equal(4);
  });
  it("cancels only an unstaked round and releases reservation once", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,rules,600); await h.cancelUnstaked(id(1));
    expect((await h.totals())[0]).to.equal(0);
    await expect(h.cancelUnstaked(id(1))).to.be.revertedWithCustomError(h,"InvalidRoundState");
    await h.open(id(2),player,owner.address,rules,600); await h.confirmStake(id(2));
    await expect(h.cancelUnstaked(id(2))).to.be.revertedWithCustomError(h,"InvalidRoundState");
  });
  it("requires exact funding amount and blocks replay", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,rules,600); await h.confirmStake(id(1)); await h.finalize(id(1),425);
    await expect(h.markFunded(id(1),424)).to.be.revertedWithCustomError(h,"FundingAmountMismatch").withArgs(424,425);
    expect((await h.totals())[1]).to.equal(425);
    await h.markFunded(id(1),425); expect((await h.totals())[1]).to.equal(0);
    expect((await h.getRound(id(1))).status).to.equal(6);
    await expect(h.markFunded(id(1),425)).to.be.revertedWithCustomError(h,"InvalidRoundState");
  });
  it("rejects duplicate ids, invalid terms, unknown ids and excessive payable", async function () {
    const {h, owner}=await setup();
    await expect(h.open(id(1),ethers.ZeroHash,owner.address,rules,1)).to.be.revertedWithCustomError(h,"InvalidTerms");
    await h.open(id(1),player,owner.address,rules,600);
    await expect(h.open(id(1),player,owner.address,rules,1)).to.be.revertedWithCustomError(h,"DuplicateRound");
    await expect(h.confirmStake(id(999))).to.be.revertedWithCustomError(h,"InvalidRoundState");
    await h.confirmStake(id(1));
    await expect(h.finalize(id(1),601)).to.be.revertedWithCustomError(h,"PayableExceedsExposure").withArgs(601,600);
  });
  it("requires nonzero exposure and respects current protected commitments", async function () {
    const {h, owner}=await setup();
    await expect(h.open(id(1),player,owner.address,rules,0)).to.be.revertedWithCustomError(h,"ZeroExposure");
    await h.setFundingContext(100,50,25);
    await expect(h.open(id(2),player,owner.address,rules,26)).to.be.revertedWithCustomError(h,"ExposureUnavailable").withArgs(26,25);
  });
});
