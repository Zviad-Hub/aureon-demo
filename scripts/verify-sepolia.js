const { ethers } = require("ethers");

const REQUIRED = [
  "SEPOLIA_RPC_URL",
  "AUC_FOUNDER_WALLET",
  "AUC_TOKEN_ADDRESS",
  "AUC_VAULT_ADDRESS",
  "AUC_GAME_TREASURY",
  "AUC_PLAYER_PROTECTION",
  "AUC_JACKPOT_TREASURY",
  "AUC_COMPANY_TREASURY"
];

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length) {
  console.error("Missing required environment values:", missing.join(", "));
  console.error("Copy .env.example to .env and fill in the verified public addresses and an RPC URL. Segment budgets are optional and must remain unset until separately approved.");
  process.exit(1);
}

const EXPECTED_CHAIN_ID = 11155111n;
const EXPECTED_SUPPLY = ethers.parseEther("100000000");
const EXPECTED_PERSONAL = ethers.parseEther("100000");
const EXPECTED_VAULT = ethers.parseEther("99900000");

const tokenAbi = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function treasuryVault() view returns (address)",
  "function isVaultSegmentRecipient(address) view returns (bool)"
];
const vaultAbi = [
  "function owner() view returns (address)",
  "function token() view returns (address)",
  "function tokenConfigured() view returns (bool)",
  "function segmentBudgetsConfigured() view returns (bool)",
  "function segmentBudget(uint8) view returns (uint256)",
  "function segmentReleased(uint8) view returns (uint256)",
  "function segmentPending(uint8) view returns (uint256)",
  "function segmentBudgetRemaining(uint8) view returns (uint256)",
  "function segmentRecipient(uint8) view returns (address)",
  "function NORMAL_DELAY() view returns (uint256)",
  "function EMERGENCY_DELAY() view returns (uint256)",
  "function MAX_EMERGENCY_AMOUNT() view returns (uint256)",
  "function pendingReserved() view returns (uint256)",
  "function paused() view returns (bool)"
];
const segmentAbi = [
  "function owner() view returns (address)",
  "function token() view returns (address)",
  "function vault() view returns (address)",
  "function tokenConfigured() view returns (bool)",
  "function vaultConfigured() view returns (bool)",
  "function expectedSegment() view returns (uint8)",
  "function segmentBalance() view returns (uint256)"
];

function sameAddress(actual, expected, label) {
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(label + " mismatch: got " + actual + ", expected " + expected);
  }
}

async function main() {
  const ADDRESS_KEYS = [
    "AUC_FOUNDER_WALLET",
    "AUC_TOKEN_ADDRESS",
    "AUC_VAULT_ADDRESS",
    "AUC_GAME_TREASURY",
    "AUC_PLAYER_PROTECTION",
    "AUC_JACKPOT_TREASURY",
    "AUC_COMPANY_TREASURY"
  ];
  for (const key of ADDRESS_KEYS) {
    if (!ethers.isAddress(process.env[key])) throw new Error(key + " is not a valid EVM address");
  }
  const BUDGET_KEYS = [
    "AUC_GAME_BUDGET",
    "AUC_PLAYER_PROTECTION_BUDGET",
    "AUC_JACKPOT_BUDGET",
    "AUC_COMPANY_BUDGET"
  ];
  const anyBudgetProvided = BUDGET_KEYS.some((key) => process.env[key] !== undefined && process.env[key] !== "");
  const allBudgetsProvided = BUDGET_KEYS.every((key) => process.env[key] !== undefined && process.env[key] !== "");
  if (anyBudgetProvided && !allBudgetsProvided) {
    throw new Error("Either leave all segment budget variables unset, or provide all four together.");
  }
  if (allBudgetsProvided) {
    for (const key of BUDGET_KEYS) {
      if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(process.env[key])) {
        throw new Error(key + " must be a non-negative decimal amount with at most 18 decimals");
      }
    }
  }

  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const network = await provider.getNetwork();
  if (network.chainId !== EXPECTED_CHAIN_ID) {
    throw new Error("Wrong network: expected Sepolia 11155111, got " + network.chainId);
  }

  const founder = ethers.getAddress(process.env.AUC_FOUNDER_WALLET);
  const tokenAddress = ethers.getAddress(process.env.AUC_TOKEN_ADDRESS);
  const vaultAddress = ethers.getAddress(process.env.AUC_VAULT_ADDRESS);
  const segmentAddresses = [
    process.env.AUC_GAME_TREASURY,
    process.env.AUC_PLAYER_PROTECTION,
    process.env.AUC_JACKPOT_TREASURY,
    process.env.AUC_COMPANY_TREASURY
  ].map(ethers.getAddress);

  const addresses = [tokenAddress, vaultAddress, ...segmentAddresses];
  for (const address of addresses) {
    const code = await provider.getCode(address);
    if (code === "0x") throw new Error("No contract bytecode at " + address);
  }

  const token = new ethers.Contract(tokenAddress, tokenAbi, provider);
  const vault = new ethers.Contract(vaultAddress, vaultAbi, provider);

  sameAddress(await token.treasuryVault(), vaultAddress, "Token-bound Vault");
  sameAddress(await vault.owner(), founder, "Vault owner");
  sameAddress(await vault.token(), tokenAddress, "Vault token");
  if (!(await vault.tokenConfigured())) throw new Error("Vault token is not configured");
  const budgetsConfigured = await vault.segmentBudgetsConfigured();
  if (budgetsConfigured !== allBudgetsProvided) {
    throw new Error("Vault budget configuration does not match the verifier environment; leave all budget variables unset for the initial locked-reserve baseline.");
  }
  if ((await vault.paused())) throw new Error("Vault is paused; investigate before proceeding");
  if ((await vault.pendingReserved()) !== 0n) {
    throw new Error("Initial deployment baseline requires zero pending Vault reservations");
  }

  if ((await token.name()) !== "AUREON") throw new Error("Unexpected token name");
  if ((await token.symbol()) !== "AUC") throw new Error("Unexpected token symbol");
  if ((await token.decimals()) !== 18n) throw new Error("Unexpected token decimals");
  if ((await token.totalSupply()) !== EXPECTED_SUPPLY) throw new Error("Total supply is not exactly 100,000,000 AUC");
  if ((await token.balanceOf(founder)) !== EXPECTED_PERSONAL) throw new Error("Founder allocation is not exactly 100,000 AUC");
  if ((await token.balanceOf(vaultAddress)) !== EXPECTED_VAULT) throw new Error("Vault allocation is not exactly 99,900,000 AUC");

  const expectedDelays = [48n * 60n * 60n, 10n * 60n, ethers.parseEther("1000000")];
  const actualDelays = [
    await vault.NORMAL_DELAY(),
    await vault.EMERGENCY_DELAY(),
    await vault.MAX_EMERGENCY_AMOUNT()
  ];
  for (let i = 0; i < expectedDelays.length; i++) {
    if (actualDelays[i] !== expectedDelays[i]) throw new Error("Vault timing / emergency cap invariant failed at index " + i);
  }

  const labels = ["Game Treasury", "Player Protection", "Jackpot Treasury", "Company Treasury"];
  const expectedBudgets = allBudgetsProvided
    ? BUDGET_KEYS.map((key) => ethers.parseEther(process.env[key]))
    : [0n, 0n, 0n, 0n];
  const totalBudget = expectedBudgets.reduce((sum, value) => sum + value, 0n);
  if (totalBudget > EXPECTED_VAULT) throw new Error("Configured segment budgets exceed the initial Vault reserve");
  if (!budgetsConfigured && totalBudget !== 0n) throw new Error("Unconfigured Vault must have zero segment budgets.");

  for (let i = 0; i < segmentAddresses.length; i++) {
    if ((await vault.segmentBudget(i)) !== expectedBudgets[i]) throw new Error(labels[i] + " budget mismatch");
    const released = await vault.segmentReleased(i);
    const pending = await vault.segmentPending(i);
    if (released + pending > expectedBudgets[i]) throw new Error(labels[i] + " budget accounting exceeds its cap");
    if ((await vault.segmentBudgetRemaining(i)) !== expectedBudgets[i] - released - pending) {
      throw new Error(labels[i] + " remaining budget accounting mismatch");
    }
    const registered = await vault.segmentRecipient(i);
    sameAddress(registered, segmentAddresses[i], labels[i] + " Vault slot");
    if (!(await token.isVaultSegmentRecipient(segmentAddresses[i]))) {
      throw new Error(labels[i] + " is not protected by the token transfer guard");
    }

    const segment = new ethers.Contract(segmentAddresses[i], segmentAbi, provider);
    sameAddress(await segment.owner(), founder, labels[i] + " owner");
    sameAddress(await segment.token(), tokenAddress, labels[i] + " token");
    sameAddress(await segment.vault(), vaultAddress, labels[i] + " Vault");
    if (!(await segment.tokenConfigured())) throw new Error(labels[i] + " token is not configured");
    if (!(await segment.vaultConfigured())) throw new Error(labels[i] + " Vault is not configured");
    if ((await segment.expectedSegment()) !== BigInt(i)) throw new Error(labels[i] + " fixed slot mismatch");
    if ((await segment.segmentBalance()) !== 0n) {
      throw new Error(labels[i] + " must have a zero balance at the initial deployment baseline");
    }
    console.log("PASS:", labels[i], segmentAddresses[i]);
  }

  console.log("\nPASS: Sepolia chain ID", network.chainId.toString());
  console.log("PASS: founder / Vault ownership, all four segment links and Vault-only segment funding guard");
  console.log("PASS: fixed token supply and initial allocations");
  console.log("PASS: Vault delays and emergency cap");
  if (budgetsConfigured) console.log("PASS: one-time segment budgets match the supplied approved values");
  else console.log("PASS: segment budgets intentionally remain unconfigured; the full 99,900,000 AUC reserve remains locked in the Vault.");
  console.log("Pending Vault reservations:", ethers.formatEther(await vault.pendingReserved()), "AUC");
  console.log("\nREAD-ONLY VERIFICATION COMPLETE. This script did not sign or send transactions.");
}

main().catch((error) => {
  console.error("\nVERIFICATION FAILED:", error.message || error);
  process.exit(1);
});
