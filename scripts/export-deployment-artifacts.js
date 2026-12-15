const fs = require("node:fs");
const path = require("node:path");
const { id } = require("ethers");

const root = path.resolve(__dirname, "..");
const outputDir = path.join(root, "deployment-console", "public", "deployment-artifacts");
fs.mkdirSync(outputDir, { recursive: true });

const contracts = [
  ["AureonGameTreasury", "AureonGameTreasury"],
  ["AureonPlayerProtectionReserve", "AureonPlayerProtectionReserve"],
  ["AureonJackpotTreasury", "AureonJackpotTreasury"],
  ["AureonCompanyTreasury", "AureonCompanyTreasury"],
  ["AureonTreasuryVault", "AureonTreasuryVault"],
  ["AureonToken", "AureonToken"]
];

for (const [sourceName, contractName] of contracts) {
  const artifactPath = path.join(root, "artifacts", "contracts", `${sourceName}.sol`, `${contractName}.json`);
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  if (!artifact.bytecode || artifact.bytecode === "0x") {
    throw new Error(`Missing deployable bytecode for ${contractName}`);
  }
  const selectors = {};
  for (const signature of ["configureToken(address)", "configureVault(address)"]) {
    selectors[signature] = id(signature).slice(0, 10);
  }
  fs.writeFileSync(
    path.join(outputDir, `${contractName}.json`),
    JSON.stringify({ contractName, abi: artifact.abi, bytecode: artifact.bytecode, selectors })
  );
}
process.stdout.write(`Exported ${contracts.length} reviewed contract artifacts for the Sepolia console.\\n`);
