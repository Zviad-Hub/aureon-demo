const hre = require("hardhat");

async function deploy(name, args) {
  const Factory = await hre.ethers.getContractFactory(name);
  const instance = await Factory.deploy(...args);
  await instance.waitForDeployment();
  return instance;
}

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 31337n) {
    throw new Error("Local rehearsal is locked to Hardhat chain 31337; refusing any remote network.");
  }

  const [owner, simulatedFounder] = await hre.ethers.getSigners();
  if (!owner || !simulatedFounder) throw new Error("Two local test signers are required.");

  const game = await deploy("AureonGameTreasury", [owner.address]);
  const protection = await deploy("AureonPlayerProtectionReserve", [owner.address]);
  const jackpot = await deploy("AureonJackpotTreasury", [owner.address]);
  const company = await deploy("AureonCompanyTreasury", [owner.address]);
  const segments = [game, protection, jackpot, company];
  const segmentAddresses = await Promise.all(segments.map((segment) => segment.getAddress()));

  const vault = await deploy("AureonTreasuryVault", [owner.address, ...segmentAddresses]);
  const vaultAddress = await vault.getAddress();
  const token = await deploy("AureonToken", [simulatedFounder.address, vaultAddress]);
  const tokenAddress = await token.getAddress();

  await (await vault.configureToken(tokenAddress)).wait();
  for (const segment of segments) {
    await (await segment.configureVault(vaultAddress)).wait();
    await (await segment.configureToken(tokenAddress)).wait();
  }

  const expectedSupply = hre.ethers.parseEther("100000000");
  const expectedFounder = hre.ethers.parseEther("100000");
  const expectedVault = hre.ethers.parseEther("99900000");
  const checks = [
    [(await token.totalSupply()) === expectedSupply, "fixed 100,000,000 AUC supply"],
    [(await token.balanceOf(simulatedFounder.address)) === expectedFounder, "simulated founder allocation"],
    [(await token.balanceOf(vaultAddress)) === expectedVault, "locked 99,900,000 AUC Vault reserve"],
    [(await token.treasuryVault()).toLowerCase() === vaultAddress.toLowerCase(), "token-to-Vault binding"],
    [await vault.tokenConfigured(), "Vault token configuration"],
    [!(await vault.segmentBudgetsConfigured()), "segment budgets remain unconfigured"]
  ];

  for (let i = 0; i < segments.length; i++) {
    checks.push(
      [(await vault.segmentRecipient(i)).toLowerCase() === segmentAddresses[i].toLowerCase(), `Vault segment slot ${i}`],
      [(await segments[i].expectedSegment()) === BigInt(i), `segment ${i} identity`],
      [(await segments[i].vault()).toLowerCase() === vaultAddress.toLowerCase(), `segment ${i} Vault link`],
      [(await segments[i].token()).toLowerCase() === tokenAddress.toLowerCase(), `segment ${i} token link`],
      [await segments[i].vaultConfigured(), `segment ${i} Vault configured`],
      [await segments[i].tokenConfigured(), `segment ${i} token configured`],
      [(await segments[i].segmentBalance()) === 0n, `segment ${i} starts empty`]
    );
  }

  const failed = checks.filter(([passed]) => !passed);
  if (failed.length) throw new Error("Rehearsal invariant failed: " + failed.map(([, label]) => label).join(", "));

  const manifest = {
    mode: "LOCAL_ONLY_REHEARSAL",
    chainId: network.chainId.toString(),
    warning: "Ephemeral Hardhat addresses and test signers only. No Sepolia transaction was sent.",
    owner: owner.address,
    simulatedFounder: simulatedFounder.address,
    contracts: {
      gameTreasury: segmentAddresses[0],
      playerProtectionReserve: segmentAddresses[1],
      jackpotTreasury: segmentAddresses[2],
      companyTreasury: segmentAddresses[3],
      treasuryVault: vaultAddress,
      token: tokenAddress
    },
    allocation: {
      totalSupply: "100000000",
      simulatedFounder: "100000",
      lockedVaultReserve: "99900000",
      segmentBudgetsConfigured: false
    },
    passedChecks: checks.length
  };
  process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write((error.stack || error.message || String(error)) + "\n");
  process.exitCode = 1;
});
