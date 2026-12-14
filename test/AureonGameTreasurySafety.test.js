const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AUREON Game Treasury safety boundary", function () {
  it("remains a locked shell until stake custody and result-proof adapters are specified", async function () {
    const [owner] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AureonGameTreasury");
    const game = await Factory.deploy(owner.address);
    await game.waitForDeployment();

    const forbiddenFunctions = [
      "openRound",
      "confirmStake",
      "finalizeResult",
      "finalizeLoss",
      "fundSettlement",
      "claim",
      "withdraw",
      "sweep",
      "payPlayer",
      "releaseToVault"
    ];

    for (const functionName of forbiddenFunctions) {
      expect(
        game.interface.fragments.some(
          (fragment) => fragment.type === "function" && fragment.name === functionName
        )
      ).to.equal(false);
    }

    await expect(game.releaseDisabled())
      .to.be.revertedWithCustomError(game, "DirectReleaseDisabled");
    await expect(game.segmentBalance())
      .to.be.revertedWithCustomError(game, "NotConfigured");
  });

  it("does not expose owner-controlled arbitrary payable or player-recipient setters", async function () {
    const [owner] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("AureonGameTreasury");
    const game = await Factory.deploy(owner.address);
    await game.waitForDeployment();

    const forbiddenFunctions = [
      "setPayout",
      "setPayableAmount",
      "setPlayerWallet",
      "setSettlementAmount",
      "executePayout",
      "ownerPayout"
    ];

    for (const functionName of forbiddenFunctions) {
      expect(
        game.interface.fragments.some(
          (fragment) => fragment.type === "function" && fragment.name === functionName
        )
      ).to.equal(false);
    }
  });
});
