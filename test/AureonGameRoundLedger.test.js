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
  const snapshot = {
    gameId: ethers.id("AUREON_TEST_GAME"),
    gameVersion: 1,
    adapter: "0x0000000000000000000000000000000000000001",
    adapterCodeHash: ethers.id("adapter-runtime-code"),
    rulesHash: rules,
    configurationHash: ethers.id("config-v1")
  };

  it("reserves exposure and prevents concurrent overbooking", async function () {
    const {h, owner}=await setup();
    await h.open(id(1), player, owner.address, 100, rules, snapshot, 600);
    expect(await h.availableBalance()).to.equal(325);
    await expect(h.open(id(2), player, owner.address, 100, rules, snapshot, 326))
      .to.be.revertedWithCustomError(h, "ExposureUnavailable").withArgs(326,325);
  });

  it("pins exact game, adapter, code, rules and configuration identity to every opened round", async function () {
    const {h, owner}=await setup();
    await h.open(id(77), player, owner.address, 100, rules, snapshot, 600);
    const round=await h.getRound(id(77));
    expect(round.stakeAmount).to.equal(100);
    expect(round.adapterSnapshot.gameId).to.equal(snapshot.gameId);
    expect(round.adapterSnapshot.gameVersion).to.equal(1);
    expect(round.adapterSnapshot.adapter).to.equal(snapshot.adapter);
    expect(round.adapterSnapshot.adapterCodeHash).to.equal(snapshot.adapterCodeHash);
    expect(round.adapterSnapshot.rulesHash).to.equal(snapshot.rulesHash);
    expect(round.adapterSnapshot.configurationHash).to.equal(snapshot.configurationHash);
  });

  it("rejects incomplete adapter snapshots before reserving exposure", async function () {
    const {h, owner}=await setup();
    const incomplete={...snapshot, configurationHash: ethers.ZeroHash};
    await expect(h.open(id(78), player, owner.address, 100, rules, incomplete, 100))
      .to.be.revertedWithCustomError(h, "InvalidTerms");
    expect((await h.totals())[0]).to.equal(0);
  });
  it("pins the exact stake amount and rejects a mismatched custody confirmation", async function () {
    const {h, owner}=await setup();
    await h.open(id(500),player,owner.address,100,rules,snapshot,600);
    expect((await h.getRound(id(500))).stakeAmount).to.equal(100);
    await expect(h.confirmStake(id(500),99)).to.be.revertedWithCustomError(h,"StakeAmountMismatch").withArgs(99,100);
    expect((await h.getRound(id(500))).status).to.equal(1);
    await h.confirmStake(id(500),100);
    expect((await h.getRound(id(500))).status).to.equal(2);
  });
  it("moves maximum exposure to the exact obligation on finalization", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,100,rules,snapshot,600); await h.confirmStake(id(1),100); await h.finalize(id(1),425);
    const [r,o]=await h.totals(); expect(r).to.equal(0); expect(o).to.equal(425);
    const round=await h.getRound(id(1)); expect(round.payableAmount).to.equal(425); expect(round.status).to.equal(3);
  });
  it("releases exposure for a zero-payable loss without creating obligation", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,100,rules,snapshot,600); await h.confirmStake(id(1),100); await h.finalize(id(1),0);
    const [r,o]=await h.totals(); expect(r).to.equal(0); expect(o).to.equal(0);
    expect((await h.getRound(id(1))).status).to.equal(4);
  });
  it("cancels only an unstaked round and releases reservation once", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,100,rules,snapshot,600); await h.cancelUnstaked(id(1));
    expect((await h.totals())[0]).to.equal(0);
    await expect(h.cancelUnstaked(id(1))).to.be.revertedWithCustomError(h,"InvalidRoundState");
    await h.open(id(2),player,owner.address,100,rules,snapshot,600); await h.confirmStake(id(2),100);
    await expect(h.cancelUnstaked(id(2))).to.be.revertedWithCustomError(h,"InvalidRoundState");
  });
  it("requires exact funding amount and blocks replay", async function () {
    const {h, owner}=await setup();
    await h.open(id(1),player,owner.address,100,rules,snapshot,600); await h.confirmStake(id(1),100); await h.finalize(id(1),425);
    await expect(h.markFunded(id(1),424)).to.be.revertedWithCustomError(h,"FundingAmountMismatch").withArgs(424,425);
    expect((await h.totals())[1]).to.equal(425);
    await h.markFunded(id(1),425); expect((await h.totals())[1]).to.equal(0);
    expect((await h.getRound(id(1))).status).to.equal(6);
    await expect(h.markFunded(id(1),425)).to.be.revertedWithCustomError(h,"InvalidRoundState");
  });
  it("never creates a funding transition for an open, unstaked, or zero-payable loss round", async function () {
    const {h, owner}=await setup();

    await h.open(id(601),player,owner.address,100,rules,snapshot,600);
    await expect(h.markFunded(id(601),0)).to.be.revertedWithCustomError(h,"InvalidRoundState");
    expect((await h.getRound(id(601))).status).to.equal(1);

    await h.confirmStake(id(601),100);
    await expect(h.markFunded(id(601),0)).to.be.revertedWithCustomError(h,"InvalidRoundState");
    expect((await h.getRound(id(601))).status).to.equal(2);

    await h.finalize(id(601),0);
    await expect(h.markFunded(id(601),0)).to.be.revertedWithCustomError(h,"InvalidRoundState");
    expect((await h.getRound(id(601))).status).to.equal(4);
    const [exposure,obligations]=await h.totals();
    expect(exposure).to.equal(0);
    expect(obligations).to.equal(0);
  });

  it("rejects duplicate ids, invalid terms, unknown ids and excessive payable", async function () {
    const {h, owner}=await setup();
    await expect(h.open(id(1),ethers.ZeroHash,owner.address,100,rules,snapshot,1)).to.be.revertedWithCustomError(h,"InvalidTerms");
    await h.open(id(1),player,owner.address,100,rules,snapshot,600);
    await expect(h.open(id(1),player,owner.address,100,rules,snapshot,1)).to.be.revertedWithCustomError(h,"DuplicateRound");
    await expect(h.confirmStake(id(999),100)).to.be.revertedWithCustomError(h,"InvalidRoundState");
    await h.confirmStake(id(1),100);
    await expect(h.finalize(id(1),601)).to.be.revertedWithCustomError(h,"PayableExceedsExposure").withArgs(601,600);
  });
  it("requires nonzero exposure and respects current protected commitments", async function () {
    const {h, owner}=await setup();
    await expect(h.open(id(1),player,owner.address,100,rules,snapshot,0)).to.be.revertedWithCustomError(h,"ZeroExposure");
    await h.setFundingContext(100,50,25);
    await expect(h.open(id(2),player,owner.address,100,rules,snapshot,26)).to.be.revertedWithCustomError(h,"ExposureUnavailable").withArgs(26,25);
  });
  it("preserves aggregate exposure and obligation invariants across a deterministic mixed lifecycle", async function () {
    const {h, owner}=await setup();
    const rounds=[];
    let expectedExposure=0n, expectedObligations=0n;
    for (let n=1;n<=20;n++) {
      const maximum=BigInt(10+(n*17)%31);
      const rid=id(100+n);
      await h.open(rid,player,owner.address,100,rules,snapshot,maximum);
      rounds.push({id:rid,maximum,status:"OPEN",payable:0n});
      expectedExposure+=maximum;
      let [exposure,obligations]=await h.totals();
      expect(exposure).to.equal(expectedExposure); expect(obligations).to.equal(expectedObligations);
    }
    for (let n=0;n<rounds.length;n++) {
      const r=rounds[n];
      if (n%5===0) {
        await h.cancelUnstaked(r.id); expectedExposure-=r.maximum; r.status="CANCELLED";
      } else {
        await h.confirmStake(r.id,100);
        const payable=BigInt((n*13)%(Number(r.maximum)+1));
        await h.finalize(r.id,payable); expectedExposure-=r.maximum;
        if (payable===0n) r.status="LOSS_FINALIZED";
        else { r.status="RESULT_FINALIZED"; r.payable=payable; expectedObligations+=payable; }
      }
      let [exposure,obligations]=await h.totals();
      expect(exposure).to.equal(expectedExposure); expect(obligations).to.equal(expectedObligations);
    }
    for (const r of rounds) {
      if (r.status==="RESULT_FINALIZED") {
        await h.markFunded(r.id,r.payable); expectedObligations-=r.payable; r.status="SETTLEMENT_FUNDED";
        const [exposure,obligations]=await h.totals();
        expect(exposure).to.equal(expectedExposure); expect(obligations).to.equal(expectedObligations);
      }
    }
    expect(expectedExposure).to.equal(0n); expect(expectedObligations).to.equal(0n);
    expect(await h.availableBalance()).to.equal(925n);
  });

});
