const { ethers } = require("ethers");

const EXPECTED_CHAIN_ID = 11155111n;
const DEFAULT_FOUNDER_WALLET = "0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc";

function validatePreflightConfig(env) {
  const rpcUrl = (env.SEPOLIA_RPC_URL || "").trim();
  const founder = (env.AUC_FOUNDER_WALLET || "").trim();
  if (!rpcUrl) throw new Error("SEPOLIA_RPC_URL is required");
  let parsed;
  try {
    parsed = new URL(rpcUrl);
  } catch {
    throw new Error("SEPOLIA_RPC_URL must be a valid URL");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("SEPOLIA_RPC_URL must use HTTP or HTTPS");
  }
  if (!founder || !ethers.isAddress(founder)) {
    throw new Error("AUC_FOUNDER_WALLET must be a valid public EVM address");
  }
  if (ethers.getAddress(founder) !== ethers.getAddress(DEFAULT_FOUNDER_WALLET)) {
    throw new Error("Founder wallet mismatch. Update the approved founder address in source and runbook only after an explicit governance decision.");
  }
  return { rpcUrl, founder: ethers.getAddress(founder) };
}

async function main() {
  const { rpcUrl, founder } = validatePreflightConfig(process.env);
  const provider = new ethers.JsonRpcProvider(rpcUrl, undefined, { staticNetwork: false });
  try {
    const network = await provider.getNetwork();
    if (network.chainId !== EXPECTED_CHAIN_ID) {
      throw new Error("Wrong RPC network: expected Ethereum Sepolia 11155111, received " + network.chainId);
    }

    const [balance, code, feeData, blockNumber] = await Promise.all([
      provider.getBalance(founder),
      provider.getCode(founder),
      provider.getFeeData(),
      provider.getBlockNumber()
    ]);

    if (code !== "0x") {
      throw new Error("Configured founder address contains contract code. Stop and review wallet type before deployment.");
    }

    console.log("PASS: RPC connected to Ethereum Sepolia (chain ID 11155111)");
    console.log("PASS: founder address matches the approved public wallet:", founder);
    console.log("PASS: founder address is an EOA (no contract bytecode detected)");
    console.log("Latest Sepolia block:", blockNumber);
    console.log("Founder Sepolia ETH balance:", ethers.formatEther(balance), "ETH");
    console.log("Current max fee per gas:", feeData.maxFeePerGas == null ? "not reported" : ethers.formatUnits(feeData.maxFeePerGas, "gwei") + " gwei");
    console.log("Current priority fee:", feeData.maxPriorityFeePerGas == null ? "not reported" : ethers.formatUnits(feeData.maxPriorityFeePerGas, "gwei") + " gwei");
    console.log("\nREAD-ONLY PREFLIGHT COMPLETE. No wallet connection, signature, approval, deployment, or transaction was requested or sent.");
    console.log("Note: this does not estimate the complete six-contract deployment gas or prove the wallet has enough ETH.");
  } finally {
    provider.destroy();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("\nSEPOLIA PREFLIGHT FAILED:", error.message || error);
    process.exit(1);
  });
}

module.exports = { validatePreflightConfig, DEFAULT_FOUNDER_WALLET, EXPECTED_CHAIN_ID };
