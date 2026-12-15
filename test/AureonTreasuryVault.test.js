const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("AureonTreasuryVault", function () {
  const parse = ethers.parseEther;

  async function deployRecipient() {
    const Mock = await ethers.getContractFactory("MockSegmentRecipient");
    const recipient = await Mock.deploy();
    await recipient.waitForDeployment();
    return recipient;
  }

  async function deploySegment(name, owner) {
    const Factory = await ethers.getContractFactory(name);
    const segment = await Factory.deploy(owner);
    await segment.waitForDeployment();
    return segment;
  }

  async function setup({ configureBudgets = true, configureToken = true } = {}) {
    const [owner, personal, outsider] = await ethers.getSigners();
    const game = await deploySegment("AureonGameTreasury", owner.address);
    const protection = await deploySegment("AureonPlayerProtectionReserve", owner.address);
    const jackpot = await deploySegment("AureonJackpotTreasury", owner.address);
    const company = await deploySegment("AureonCompanyTreasury", owner.address);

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

    if (configureToken) {
      await vault.configureToken(await token.getAddress());
      for (const segment of [game, protection, jackpot, company]) {
        await segment.configureVault(await vault.getAddress());
        await segment.configureToken(await token.getAddress());
      }
    }
    if (configureToken && configureBudgets) {
      await vault.configureSegmentBudgets([
        parse("60000000"),
        parse("20000000"),
        parse("10000000"),
        parse("9900000")
      ]);
    }
    return { owner, personal, outsider, game, protection, jackpot, company, vault, token };
  }

  it("receives the fixed reserve and locks one-time segment budgets", async function () {
    const { vault, token } = await setup();
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99900000"));
    expect(await vault.segmentBudgetsConfigured()).to.equal(true);
    expect(await vault.segmentBudget(0)).to.equal(parse("60000000"));
    expect(await vault.segmentBudget(1)).to.equal(parse("20000000"));
    expect(await vault.segmentBudget(2)).to.equal(parse("10000000"));
    expect(await vault.segmentBudget(3)).to.equal(parse("9900000"));
    await expect(vault.configureToken(await token.getAddress()))
      .to.be.revertedWithCustomError(vault, "TokenAlreadyConfigured");
    await expect(vault.configureSegmentBudgets([0, 0, 0, 0]))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetsAlreadyConfigured");
  });

  it("fails closed until every fixed segment proves reciprocal Vault and token configuration", async function () {
    const { vault, token, game, protection, jackpot, company } = await setup({
      configureBudgets: false,
      configureToken: false
    });
    await vault.configureToken(await token.getAddress());

    const segments = [game, protection, jackpot, company];
    for (const segment of segments.slice(0, 3)) {
      await segment.configureVault(await vault.getAddress());
      await segment.configureToken(await token.getAddress());
    }

    const budgets = [parse("60000000"), parse("20000000"), parse("10000000"), parse("9900000")];
    await expect(vault.configureSegmentBudgets(budgets))
      .to.be.revertedWithCustomError(vault, "InvalidSegmentConfiguration");

    // Even a correct Vault link is insufficient while the final segment lacks token wiring.
    await company.configureVault(await vault.getAddress());
    await expect(vault.configureSegmentBudgets(budgets))
      .to.be.revertedWithCustomError(vault, "InvalidSegmentConfiguration");

    await company.configureToken(await token.getAddress());
    await vault.configureSegmentBudgets(budgets);
    expect(await vault.segmentBudgetsConfigured()).to.equal(true);
  });

  it("rejects a token whose immutable Vault binding points to a different Vault", async function () {
    const { vault } = await setup({ configureToken: false });
    const { token: otherVaultToken } = await setup();

    await expect(vault.configureToken(await otherVaultToken.getAddress()))
      .to.be.revertedWithCustomError(vault, "InvalidTokenVault");
    expect(await vault.tokenConfigured()).to.equal(false);
  });

  it("requires segment budgets before any release and rejects budgets above the Vault reserve", async function () {
    const { vault } = await setup({ configureBudgets: false });
    await expect(vault.requestTransfer(0, parse("1"), false))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetsNotConfigured");
    await expect(vault.configureSegmentBudgets([parse("100000000"), 0, 0, 0]))
      .to.be.revertedWithCustomError(vault, "InsufficientVaultBalance");
    await vault.configureSegmentBudgets([parse("60000000"), parse("20000000"), parse("10000000"), parse("9900000")]);
    await vault.requestTransfer(0, parse("1"), false);
    expect(await vault.segmentPending(0)).to.equal(parse("1"));
  });

  it("keeps any unallocated Vault remainder permanently unavailable to segment requests", async function () {
    const { vault, token } = await setup({ configureBudgets: false });
    await vault.configureSegmentBudgets([parse("100"), 0, 0, 0]);

    await expect(vault.requestTransfer(0, parse("101"), false))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetExceeded");
    await expect(vault.requestTransfer(1, parse("1"), false))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetExceeded");

    expect(await vault.segmentBudgetRemaining(0)).to.equal(parse("100"));
    expect(await token.balanceOf(await vault.getAddress())).to.equal(parse("99900000"));
  });

  it("rejects ordinary execution before 48 hours and allows it after", async function () {
    const { vault, token, game } = await setup();
    await vault.requestTransfer(0, parse("1000"), false);

    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "DelayNotElapsed");

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    const vaultBefore = await token.balanceOf(await vault.getAddress());
    const gameBefore = await token.balanceOf(await game.getAddress());
    await vault.executeRequest(1);
    const vaultAfter = await token.balanceOf(await vault.getAddress());
    const gameAfter = await token.balanceOf(await game.getAddress());

    expect(vaultBefore - vaultAfter).to.equal(parse("1000"));
    expect(gameAfter - gameBefore).to.equal(parse("1000"));
    expect(await vault.segmentReleased(0)).to.equal(parse("1000"));
    expect(await vault.segmentBudgetRemaining(0)).to.equal(parse("59999000"));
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

  it("enforces isolated segment budgets and releases pending budget on cancellation", async function () {
    const { vault } = await setup();

    await vault.requestTransfer(0, parse("60000000"), false);
    await expect(vault.requestTransfer(0, parse("1"), false))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetExceeded");
    await vault.requestTransfer(1, parse("20000000"), false);

    expect(await vault.pendingReserved()).to.equal(parse("80000000"));
    expect(await vault.segmentPending(0)).to.equal(parse("60000000"));
    expect(await vault.segmentPending(1)).to.equal(parse("20000000"));

    await vault.cancelRequest(1);
    expect(await vault.pendingReserved()).to.equal(parse("20000000"));
    expect(await vault.segmentPending(0)).to.equal(0n);
    expect(await vault.segmentBudgetRemaining(0)).to.equal(parse("60000000"));

    await vault.requestTransfer(0, parse("60000000"), false);
    expect(await vault.segmentPending(0)).to.equal(parse("60000000"));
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

  it("preserves aggregate and per-segment reservations under interleaved requests, cancellation, and execution", async function () {
    const { vault, token, game, protection, jackpot, company } = await setup();

    await vault.requestTransfer(0, parse("1000000"), false);
    await vault.requestTransfer(1, parse("2000000"), false);
    await vault.requestTransfer(2, parse("3000000"), false);
    await vault.requestTransfer(3, parse("4000000"), false);

    expect(await vault.pendingReserved()).to.equal(parse("10000000"));
    expect(await vault.segmentPending(0)).to.equal(parse("1000000"));
    expect(await vault.segmentPending(1)).to.equal(parse("2000000"));
    expect(await vault.segmentPending(2)).to.equal(parse("3000000"));
    expect(await vault.segmentPending(3)).to.equal(parse("4000000"));

    await vault.cancelRequest(2);
    expect(await vault.pendingReserved()).to.equal(parse("8000000"));
    expect(await vault.segmentBudgetRemaining(1)).to.equal(parse("20000000"));

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    await Promise.all([1, 3, 4].map((id) => vault.executeRequest(id)));

    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("1000000"));
    expect(await token.balanceOf(await protection.getAddress())).to.equal(0n);
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(parse("3000000"));
    expect(await token.balanceOf(await company.getAddress())).to.equal(parse("4000000"));
    expect(await vault.pendingReserved()).to.equal(0n);

    expect(await vault.segmentReleased(0)).to.equal(parse("1000000"));
    expect(await vault.segmentReleased(1)).to.equal(0n);
    expect(await vault.segmentReleased(2)).to.equal(parse("3000000"));
    expect(await vault.segmentReleased(3)).to.equal(parse("4000000"));
  });

  it("cannot use an emergency request to exceed the Game Treasury's remaining budget", async function () {
    const { vault } = await setup({ configureBudgets: false });
    await vault.configureSegmentBudgets([parse("500"), 0, 0, 0]);

    await expect(vault.requestTransfer(0, parse("501"), true))
      .to.be.revertedWithCustomError(vault, "SegmentBudgetExceeded");

    await vault.requestTransfer(0, parse("500"), true);
    expect(await vault.segmentPending(0)).to.equal(parse("500"));
    expect(await vault.segmentBudgetRemaining(0)).to.equal(0n);
  });

it("uses two-step ownership transfer and keeps the pending owner powerless until acceptance", async function () {
    const { vault, owner, outsider } = await setup();

    await vault.transferOwnership(outsider.address);
    expect(await vault.owner()).to.equal(owner.address);
    expect(await vault.pendingOwner()).to.equal(outsider.address);

    await expect(vault.connect(outsider).requestTransfer(0, parse("1"), false))
      .to.be.reverted;

    await vault.connect(outsider).acceptOwnership();
    expect(await vault.owner()).to.equal(outsider.address);
    expect(await vault.pendingOwner()).to.equal(ethers.ZeroAddress);

    await expect(vault.requestTransfer(0, parse("1"), false)).to.be.reverted;
    await vault.connect(outsider).requestTransfer(0, parse("1"), false);
    expect(await vault.pendingReserved()).to.equal(parse("1"));
  });

  it("allows the owner to cancel a matured but unexecuted request, releasing both reservations", async function () {
    const { vault } = await setup();
    await vault.requestTransfer(0, parse("750"), false);

    await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
    await ethers.provider.send("evm_mine", []);

    await vault.cancelRequest(1);
    expect(await vault.pendingReserved()).to.equal(0n);
    expect(await vault.segmentPending(0)).to.equal(0n);
    expect(await vault.segmentBudgetRemaining(0)).to.equal(parse("60000000"));

    await expect(vault.executeRequest(1))
      .to.be.revertedWithCustomError(vault, "RequestAlreadyFinal");
  });

  it("allows cancellation while paused so an unsafe pending request can be cleared", async function () {
    const { vault } = await setup();
    await vault.requestTransfer(0, parse("125"), true);
    await vault.emergencyPause();

    await vault.cancelRequest(1);
    expect(await vault.pendingReserved()).to.equal(0n);
    expect(await vault.segmentPending(0)).to.equal(0n);
    expect(await vault.paused()).to.equal(true);
  });

  it("preserves Vault accounting invariants across a deterministic mixed request/cancel/execute sequence", async function () {
    const { vault, token } = await setup();
    const segments = [0, 1, 2, 3];
    const records = [];
    let seed = 0xA0E2026;
    const random = (max) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % max;
    };

    async function assertInvariants() {
      const pendingBySegment = [];
      let pendingSum = 0n;
      let releasedSum = 0n;
      for (const segment of segments) {
        const pending = await vault.segmentPending(segment);
        const released = await vault.segmentReleased(segment);
        const budget = await vault.segmentBudget(segment);
        expect(released + pending).to.be.at.most(budget);
        pendingBySegment.push(pending);
        pendingSum += pending;
        releasedSum += released;
      }
      expect(await vault.pendingReserved()).to.equal(pendingSum);
      expect(await token.balanceOf(await vault.getAddress())).to.be.at.least(pendingSum);
      expect(await token.balanceOf(await vault.getAddress()) + releasedSum).to.equal(parse("99900000"));
    }

    for (let step = 0; step < 80; step++) {
      const action = random(3);
      const pendingRecords = records.filter((record) => record.state === "pending");

      if (action === 0 || pendingRecords.length === 0) {
        const segment = random(4);
        const amount = parse(String(random(5) + 1));
        const freeBalance = await token.balanceOf(await vault.getAddress()) - await vault.pendingReserved();
        if (await vault.segmentBudgetRemaining(segment) >= amount && freeBalance >= amount) {
          const requestId = await vault.nextRequestId();
          await vault.requestTransfer(segment, amount, false);
          records.push({ id: requestId, state: "pending" });
        }
      } else if (action === 1) {
        const record = pendingRecords[random(pendingRecords.length)];
        await vault.cancelRequest(record.id);
        record.state = "cancelled";
      } else {
        const record = pendingRecords[random(pendingRecords.length)];
        await ethers.provider.send("evm_increaseTime", [48 * 60 * 60]);
        await ethers.provider.send("evm_mine", []);
        await vault.executeRequest(record.id);
        record.state = "executed";
      }

      await assertInvariants();
    }
  });


  it("atomically funds a finalized payout claim and clears the controller obligation", async function () {
    const { personal, game, protection, jackpot, company, vault, token } = await setup();
    const Controller = await ethers.getContractFactory("MockAureonStakeTermsController");
    const controller = await Controller.deploy(await game.getAddress(), await vault.getAddress());
    await controller.waitForDeployment();
    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    const roundId = ethers.id("vault-atomic-payout-round");
    const playerRef = ethers.id("vault-atomic-payout-player");
    const rulesVersion = ethers.id("vault-atomic-payout-rules");
    const payout = parse("10");
    await network.provider.send("hardhat_setBalance", [
      await vault.getAddress(), "0x1000000000000000000"
    ]);
    await network.provider.send("hardhat_impersonateAccount", [await vault.getAddress()]);
    const vaultSigner = await ethers.getSigner(await vault.getAddress());
    await token.connect(vaultSigner).transfer(await game.getAddress(), parse("50"));
    await controller.setSettlementTerms(
      roundId, playerRef, personal.address, payout, rulesVersion, 3
    );

    await expect(vault.fundPlayerSettlement(roundId))
      .to.emit(vault, "PlayerSettlementFunded")
      .withArgs(
        roundId,
        ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
          ["address", "bytes32"], [await vault.getAddress(), roundId]
        )),
        personal.address,
        payout,
        rulesVersion
      );

    const companyGross = (payout * 700n) / 10_000n;
    const jackpotContribution = (companyGross * 100n) / 10_000n;
    const playerNet = payout - companyGross;
    expect(await token.balanceOf(await game.getAddress())).to.equal(parse("40"));
    expect(await token.balanceOf(await protection.getAddress())).to.equal(playerNet);
    expect(await token.balanceOf(await company.getAddress())).to.equal(companyGross - jackpotContribution);
    expect(await token.balanceOf(await jackpot.getAddress())).to.equal(jackpotContribution);
    expect((await controller.settlementTerms(roundId)).status).to.equal(6);
    expect(await protection.totalUnpaidLiability()).to.equal(playerNet);

    const claimId = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(
      ["address", "bytes32"], [await vault.getAddress(), roundId]
    ));
    const claim = await protection.claims(claimId);
    expect(claim.playerRef).to.equal(playerRef);
    expect(claim.boundWallet).to.equal(personal.address);
    expect(claim.grossFunded).to.equal(playerNet);
    expect(claim.rulesVersion).to.equal(rulesVersion);

    await expect(vault.fundPlayerSettlement(roundId))
      .to.be.revertedWithCustomError(vault, "InvalidSettlementTerms");
    expect(await token.balanceOf(await protection.getAddress())).to.equal(playerNet);
    expect(await protection.totalUnpaidLiability()).to.equal(playerNet);
  });

  it("reverts the entire settlement when Game Treasury has only protected player principal", async function () {
    const { personal, game, protection, vault, token } = await setup();
    const Controller = await ethers.getContractFactory("MockAureonStakeTermsController");
    const controller = await Controller.deploy(await game.getAddress(), await vault.getAddress());
    await controller.waitForDeployment();
    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    const roundId = ethers.id("vault-atomic-payout-protected-principal");
    const playerRef = ethers.id("vault-protected-principal-player");
    const rulesVersion = ethers.id("vault-protected-principal-rules");
    const principal = parse("25");
    const payout = parse("1");

    await network.provider.send("hardhat_setBalance", [
      await vault.getAddress(), "0x1000000000000000000"
    ]);
    await network.provider.send("hardhat_impersonateAccount", [await vault.getAddress()]);
    const vaultSigner = await ethers.getSigner(await vault.getAddress());
    await token.connect(vaultSigner).transfer(await game.getAddress(), principal);
    await controller.setTerms(roundId, playerRef, personal.address, principal, 1);
    // Record through the configured Vault identity in this isolated integration test.
    await game.connect(vaultSigner).recordStakePrincipal(roundId);

    await controller.setSettlementTerms(
      roundId, playerRef, personal.address, payout, rulesVersion, 3
    );
    await expect(vault.fundPlayerSettlement(roundId))
      .to.be.revertedWithCustomError(game, "InsufficientFreeLiquidity")
      .withArgs(0, payout);

    expect(await token.balanceOf(await game.getAddress())).to.equal(principal);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(0);
    expect((await controller.settlementTerms(roundId)).status).to.equal(3);
    expect(await protection.totalUnpaidLiability()).to.equal(0);
  });

  it("rejects a Vault settlement controller that differs from the Game Treasury's frozen controller", async function () {
    const { game, vault } = await setup();
    const Controller = await ethers.getContractFactory("MockAureonStakeTermsController");
    const gameController = await Controller.deploy(await game.getAddress(), await vault.getAddress());
    const vaultController = await Controller.deploy(await game.getAddress(), await vault.getAddress());
    await gameController.waitForDeployment();
    await vaultController.waitForDeployment();

    await game.configureStakeController(await gameController.getAddress());
    await expect(vault.configureStakeIngress(await vaultController.getAddress()))
      .to.be.revertedWithCustomError(vault, "InvalidStakeIngressConfiguration");
  });

  it("rolls back both token transfers and the claim when the final controller step fails", async function () {
    const { personal, game, protection, vault, token } = await setup();
    const Controller = await ethers.getContractFactory("MockAureonStakeTermsController");
    const controller = await Controller.deploy(await game.getAddress(), await vault.getAddress());
    await controller.waitForDeployment();
    await game.configureStakeController(await controller.getAddress());
    await vault.configureStakeIngress(await controller.getAddress());

    const roundId = ethers.id("vault-atomic-payout-rollback");
    const playerRef = ethers.id("vault-atomic-rollback-player");
    const rulesVersion = ethers.id("vault-atomic-rollback-rules");
    const payout = parse("10");
    await network.provider.send("hardhat_setBalance", [
      await vault.getAddress(), "0x1000000000000000000"
    ]);
    await network.provider.send("hardhat_impersonateAccount", [await vault.getAddress()]);
    const vaultSigner = await ethers.getSigner(await vault.getAddress());
    await token.connect(vaultSigner).transfer(await game.getAddress(), parse("50"));
    await controller.setSettlementTerms(
      roundId, playerRef, personal.address, payout, rulesVersion, 3
    );
    await controller.setFailSettlementMark(true);

    const gameBefore = await token.balanceOf(await game.getAddress());
    const vaultBefore = await token.balanceOf(await vault.getAddress());
    const protectionBefore = await token.balanceOf(await protection.getAddress());

    await expect(vault.fundPlayerSettlement(roundId))
      .to.be.revertedWith("MOCK_MARK_FAILED");

    expect(await token.balanceOf(await game.getAddress())).to.equal(gameBefore);
    expect(await token.balanceOf(await vault.getAddress())).to.equal(vaultBefore);
    expect(await token.balanceOf(await protection.getAddress())).to.equal(protectionBefore);
    expect(await protection.totalFunded()).to.equal(0);
    expect(await protection.totalUnpaidLiability()).to.equal(0);
    expect((await controller.settlementTerms(roundId)).status).to.equal(3);
  });
});
