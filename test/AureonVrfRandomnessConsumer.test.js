const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("AureonVrfRandomnessConsumer", function () {
  const gameId = ethers.id("AUREON_VRF_TEST_GAME");
  const rulesHash = ethers.id("AUREON_VRF_TEST_RULES_V1");
  const config = ethers.toUtf8Bytes("AUREON_VRF_TEST_CONFIG_V1");
  const protocolHash = ethers.id("AUREON_VRF_TEST_PROTOCOL_V1");
  const keyHash = ethers.id("AUREON_VRF_TEST_KEY_HASH");
  const stake = 100n;

  let owner, player, outsider, registry, adapter, treasury, controller, vaultCaller, coordinator, consumer;

  async function openAndConfirm(roundId, wallet = player) {
    await controller.connect(owner).openRound({
      roundId,
      gameId,
      gameVersion: 1,
      playerRef: ethers.keccak256(ethers.toUtf8Bytes("player:" + wallet.address)),
      playerWallet: wallet.address,
      protocolHash,
      stakeAmount: stake,
      config
    });
    await vaultCaller.confirm(await controller.getAddress(), roundId, stake);
  }

  beforeEach(async function () {
    [owner, player, outsider] = await ethers.getSigners();

    const Registry = await ethers.getContractFactory("AureonGameAdapterRegistry");
    registry = await Registry.deploy(owner.address);
    await registry.waitForDeployment();

    const Adapter = await ethers.getContractFactory("MockAureonGameAdapter");
    adapter = await Adapter.deploy(gameId, 1, rulesHash, ethers.keccak256(config));
    await adapter.waitForDeployment();
    await registry.registerAdapter(await adapter.getAddress());

    const Treasury = await ethers.getContractFactory("MockGameTreasuryBalance");
    treasury = await Treasury.deploy(ethers.parseEther("1000"));
    await treasury.waitForDeployment();

    const Controller = await ethers.getContractFactory("AureonGameRoundController");
    controller = await Controller.deploy(owner.address, await registry.getAddress(), await treasury.getAddress());
    await controller.waitForDeployment();

    const VaultCaller = await ethers.getContractFactory("MockAureonStakeVaultCaller");
    vaultCaller = await VaultCaller.deploy();
    await vaultCaller.waitForDeployment();
    await controller.configureStakeVault(await vaultCaller.getAddress());
    await controller.setOperator(owner.address, true);
    await controller.setRiskPolicy(0, 0);

    const Coordinator = await ethers.getContractFactory("MockVRFCoordinatorV2Plus");
    coordinator = await Coordinator.deploy();
    await coordinator.waitForDeployment();

    const Consumer = await ethers.getContractFactory("AureonVrfRandomnessConsumer");
    consumer = await Consumer.deploy(
      await coordinator.getAddress(),
      await controller.getAddress(),
      77,
      keyHash,
      12,
      250000,
      true
    );
    await consumer.waitForDeployment();
    await controller.setRandomnessVerifier(await consumer.getAddress(), true);
  });

  it("requires a stake-confirmed round and stores a single request bound to frozen round terms", async function () {
    const roundId = ethers.id("vrf-round-before-stake");
    await controller.connect(owner).openRound({
      roundId,
      gameId,
      gameVersion: 1,
      playerRef: ethers.id("vrf-player-before-stake"),
      playerWallet: player.address,
      protocolHash,
      stakeAmount: stake,
      config
    });

    await expect(consumer.connect(player).requestRandomness(roundId))
      .to.be.revertedWithCustomError(consumer, "InvalidRoundState")
      .withArgs(roundId, 1);

    await vaultCaller.confirm(await controller.getAddress(), roundId, stake);
    await consumer.connect(player).requestRandomness(roundId);

    const requestId = await consumer.requestIdForRound(roundId);
    expect(requestId).to.equal(1);
    expect(await consumer.roundForRequestId(requestId)).to.equal(roundId);
    expect(await consumer.requestExists(requestId)).to.equal(true);
    expect(await consumer.fulfilled(requestId)).to.equal(false);
    expect(await coordinator.requestConsumer(requestId)).to.equal(await consumer.getAddress());
    expect(await coordinator.requestSubscription(requestId)).to.equal(77);
    expect(await coordinator.requestConfirmations(requestId)).to.equal(12);
    expect(await coordinator.requestCallbackGasLimit(requestId)).to.equal(250000);
    expect(await coordinator.requestNumWords(requestId)).to.equal(1);
    expect(await coordinator.requestNativePayment(requestId)).to.equal(true);

    await expect(consumer.connect(outsider).requestRandomness(roundId))
      .to.be.revertedWithCustomError(consumer, "RoundAlreadyRequested");
  });

  it("rejects a direct spoofed callback and ignores unknown or duplicate coordinator callbacks", async function () {
    const roundId = ethers.id("vrf-round-callback-guard");
    await openAndConfirm(roundId);
    await consumer.requestRandomness(roundId);
    const requestId = await consumer.requestIdForRound(roundId);

    await expect(consumer.connect(outsider).rawFulfillRandomWords(requestId, [123]))
      .to.be.revertedWithCustomError(consumer, "OnlyCoordinatorCanFulfill");

    await expect(coordinator.fulfill(await consumer.getAddress(), 999, 456))
      .to.emit(consumer, "RandomnessFulfillmentIgnored")
      .withArgs(999);
    expect(await consumer.fulfilled(999)).to.equal(false);

    await coordinator.fulfill(await consumer.getAddress(), requestId, 123456);
    expect(await consumer.fulfilled(requestId)).to.equal(true);
    expect(await consumer.randomWordForRequestId(requestId)).to.equal(123456);

    await expect(coordinator.fulfill(await consumer.getAddress(), requestId, 999999))
      .to.emit(consumer, "RandomnessFulfillmentIgnored")
      .withArgs(requestId);
    expect(await consumer.randomWordForRequestId(requestId)).to.equal(123456);
  });

  it("finalizes two concurrent requests out of order and never cross-wires player rounds", async function () {
    const firstRound = ethers.id("vrf-concurrent-round-one");
    const secondRound = ethers.id("vrf-concurrent-round-two");
    const [, , secondPlayer] = await ethers.getSigners();

    await openAndConfirm(firstRound, player);
    await openAndConfirm(secondRound, secondPlayer);
    await consumer.requestRandomness(firstRound);
    await consumer.requestRandomness(secondRound);

    const firstRequest = await consumer.requestIdForRound(firstRound);
    const secondRequest = await consumer.requestIdForRound(secondRound);
    expect(firstRequest).to.not.equal(secondRequest);

    await coordinator.fulfill(await consumer.getAddress(), secondRequest, 2222);
    await coordinator.fulfill(await consumer.getAddress(), firstRequest, 1111);

    await adapter.setPayableAmount(150);
    await consumer.connect(outsider).finalizeFromVrf(secondRequest);
    await consumer.connect(player).finalizeFromVrf(firstRequest);

    expect((await controller.getRound(firstRound)).status).to.equal(3);
    expect((await controller.getRound(secondRound)).status).to.equal(3);
    expect((await controller.getRound(firstRound)).payableAmount).to.equal(150);
    expect((await controller.getRound(secondRound)).payableAmount).to.equal(150);
    expect(await consumer.finalized(firstRound)).to.equal(true);
    expect(await consumer.finalized(secondRound)).to.equal(true);
    expect((await controller.totals())[1]).to.equal(300);
    expect(await consumer.roundForRequestId(firstRequest)).to.equal(firstRound);
    expect(await consumer.roundForRequestId(secondRequest)).to.equal(secondRound);

    await expect(consumer.finalizeFromVrf(firstRequest))
      .to.be.revertedWithCustomError(consumer, "AlreadyFinalized")
      .withArgs(firstRound);
  });

  it("keeps the verified word and permits only same-word retry after controller rejection", async function () {
    const roundId = ethers.id("vrf-finalize-retry-round");
    await openAndConfirm(roundId);
    await consumer.requestRandomness(roundId);
    const requestId = await consumer.requestIdForRound(roundId);
    await coordinator.fulfill(await consumer.getAddress(), requestId, 0);

    await adapter.setPayableAmount(250); // Maximum outflow for this stake is 200.
    await expect(consumer.finalizeFromVrf(requestId)).to.be.reverted;
    expect(await consumer.fulfilled(requestId)).to.equal(true);
    expect(await consumer.finalized(roundId)).to.equal(false);
    expect(await consumer.randomWordForRequestId(requestId)).to.equal(0);

    await expect(consumer.requestRandomness(roundId))
      .to.be.revertedWithCustomError(consumer, "RoundAlreadyRequested");

    await adapter.setPayableAmount(125);
    await consumer.finalizeFromVrf(requestId);
    expect(await consumer.finalized(roundId)).to.equal(true);
    expect((await controller.getRound(roundId)).payableAmount).to.equal(125);
  });

  it("makes the inherited coordinator migration authority explicit and owner-gated", async function () {
    const replacementCoordinator = await (await ethers.getContractFactory("MockVRFCoordinatorV2Plus")).deploy();
    await replacementCoordinator.waitForDeployment();

    await expect(consumer.connect(outsider).setCoordinator(await replacementCoordinator.getAddress()))
      .to.be.revertedWithCustomError(consumer, "OnlyOwnerOrCoordinator");

    await expect(consumer.connect(owner).setCoordinator(await replacementCoordinator.getAddress()))
      .to.emit(consumer, "CoordinatorSet")
      .withArgs(await replacementCoordinator.getAddress());

    expect(await consumer.s_vrfCoordinator()).to.equal(await replacementCoordinator.getAddress());
  });

});
