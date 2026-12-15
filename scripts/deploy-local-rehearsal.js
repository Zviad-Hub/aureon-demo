const hre = require("hardhat");

const gasReport = [];

async function recordGas(label, txPromise) {
  const tx = await txPromise;
  const receipt = await tx.wait();
  gasReport.push({
    label,
    gasUsed: receipt.gasUsed.toString(),
    effectiveGasPriceWei: receipt.gasPrice?.toString() ?? null
  });
  return receipt;
}

async function deploy(name, args) {
  const Factory = await hre.ethers.getContractFactory(name);
  const instance = await Factory.deploy(...args);
  await instance.waitForDeployment();
  await recordGas(`deploy ${name}`, instance.deploymentTransaction());
  return instance;
}

async function main() {
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== 31337n) {
    throw new Error("Local rehearsal is locked to Hardhat chain 31337; refusing any remote network.");
  }

  // The founder explicitly confirmed one wallet for ownership and the 100,000 AUC allocation.
  const [founderWallet] = await hre.ethers.getSigners();
  if (!founderWallet) throw new Error("A local founder test signer is required.");
  const founderOwner = founderWallet;
  const personalAllocationRecipient = founderWallet;

  const game = await deploy("AureonGameTreasury", [founderOwner.address]);
  const protection = await deploy("AureonPlayerProtectionReserve", [founderOwner.address]);
  const jackpot = await deploy("AureonJackpotTreasury", [founderOwner.address]);
  const company = await deploy("AureonCompanyTreasury", [founderOwner.address]);
  const segments = [game, protection, jackpot, company];
  const segmentAddresses = await Promise.all(segments.map((segment) => segment.getAddress()));

  const vault = await deploy("AureonTreasuryVault", [founderOwner.address, ...segmentAddresses]);
  const vaultAddress = await vault.getAddress();
  const token = await deploy("AureonToken", [personalAllocationRecipient.address, vaultAddress]);
  const tokenAddress = await token.getAddress();

  await recordGas("configure Vault token", vault.configureToken(tokenAddress));
  for (let i = 0; i < segments.length; i++) {
    await recordGas(`configure segment ${i} Vault`, segments[i].configureVault(vaultAddress));
    await recordGas(`configure segment ${i} token`, segments[i].configureToken(tokenAddress));
  }

  const expectedSupply = hre.ethers.parseEther("100000000");
  const expectedFounderAllocation = hre.ethers.parseEther("100000");
  const expectedVault = hre.ethers.parseEther("99900000");
  const checks = [
    [(await vault.owner()).toLowerCase() === founderOwner.address.toLowerCase(), "founder owner controls Treasury Vault"],
    [(await token.totalSupply()) === expectedSupply, "fixed 100,000,000 AUC supply"],
    [(await token.balanceOf(personalAllocationRecipient.address)) === expectedFounderAllocation, "100,000 AUC goes to explicit personal allocation recipient"],
    [(await token.balanceOf(founderOwner.address)) === expectedFounderAllocation, "same founder wallet receives the explicit 100,000 AUC personal allocation"],
    [(await token.balanceOf(vaultAddress)) === expectedVault, "locked 99,900,000 AUC Vault reserve"],
    [(await token.treasuryVault()).toLowerCase() === vaultAddress.toLowerCase(), "token-to-Vault binding"],
    [await vault.tokenConfigured(), "Vault token configuration"],
    [!(await vault.segmentBudgetsConfigured()), "segment budgets remain unconfigured"]
  ];

  for (let i = 0; i < segments.length; i++) {
    checks.push(
      [(await segments[i].owner()).toLowerCase() === founderOwner.address.toLowerCase(), `founder owns segment ${i}`],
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
    warning: "Ephemeral Hardhat test signers only. No Sepolia transaction was sent.",
    owner: founderOwner.address,
    personalAllocationRecipient: personalAllocationRecipient.address,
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
      personalAllocation: "100000",
      lockedVaultReserve: "99900000",
      segmentBudgetsConfigured: false
    },
    passedChecks: checks.length,
    localGasRehearsal: {
      transactions: gasReport,
      transactionCount: gasReport.length,
      totalGasUsed: gasReport.reduce((sum, entry) => sum + BigInt(entry.gasUsed), 0n).toString(),
      note: "Gas units measured on local Hardhat only; multiply by live Sepolia fee data for an estimate, not a guaranteed fee."
    }
  };
  process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write((error.stack || error.message || String(error)) + "\n");
  process.exitCode = 1;
});
