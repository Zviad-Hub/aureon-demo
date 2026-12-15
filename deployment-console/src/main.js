import { OKXUniversalConnectUI } from "@okxconnect/ui";
import { inspectWalletSession, SEPOLIA_CHAIN, FOUNDER_ADDRESS } from "./wallet-session.js";
import { AUC_DEPLOYMENT_PLAN } from "./deployment-plan.js";
import "./style.css";

const app = document.querySelector("#app");
const ARTIFACT_NAMES = [
  "AureonGameTreasury",
  "AureonPlayerProtectionReserve",
  "AureonJackpotTreasury",
  "AureonCompanyTreasury",
  "AureonTreasuryVault",
  "AureonToken"
];
const PROGRESS_KEY = "aureon-auc-sepolia-deployment-v1";
const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";
let walletUi;
let artifacts = {};
let busy = false;
let progress = loadProgress();

app.innerHTML = `
  <main class="shell">
    <header><div class="mark">A</div><div><p class="eyebrow">AUREON • TOKEN FOUNDATION</p><h1>Deployment Console</h1></div></header>
    <section class="panel">
      <div class="tag"><span class="pulse"></span> TESTNET ONLY</div>
      <h2>Connect your OKX wallet</h2>
      <p class="intro">Connect the founder wallet on Ethereum Sepolia. No transaction is sent by connecting.</p>
      <div class="detail"><span>Required network</span><strong>Ethereum Sepolia · Chain ID 11155111</strong></div>
      <div class="detail"><span>Expected owner wallet</span><code id="expected-wallet"></code></div>
      <div id="status" class="status" role="status" aria-live="polite">Wallet not connected.</div>
      <div id="wallet" class="wallet hidden"></div>
      <div class="actions">
        <button id="connect">Connect OKX Wallet</button>
        <button id="disconnect" class="secondary hidden">Disconnect</button>
      </div>
      <p class="notice">Connection alone never moves funds. Never enter a recovery phrase or private key here.</p>
    </section>
    <section class="panel plan-panel" aria-labelledby="plan-title">
      <div class="tag">DEPLOYMENT BLUEPRINT</div>
      <h2 id="plan-title">AUC foundation sequence</h2>
      <p class="intro">Six contracts, followed by nine one-time wiring transactions. Each transaction is submitted separately and requires your OKX approval.</p>
      <div class="detail"><span>Network</span><strong id="plan-network"></strong></div>
      <div class="detail"><span>Fixed supply</span><strong id="plan-supply"></strong></div>
      <div class="detail"><span>Personal allocation</span><strong id="plan-personal"></strong></div>
      <div class="detail"><span>Locked Vault reserve</span><strong id="plan-reserve"></strong></div>
      <ol id="deployment-order" class="deployment-order"></ol>
      <div class="notice-block"><strong>Initial reserve lock</strong><ul id="reserve-policy"></ul></div>
    </section>
    <section class="panel deploy-panel" aria-labelledby="deploy-title">
      <div class="tag">WALLET-SIGNED ACTIONS · SEPOLIA ONLY</div>
      <h2 id="deploy-title">Deploy AUC foundation</h2>
      <p class="intro">The console will prepare one transaction at a time. Review the operation and gas estimate, then approve it in OKX. No background or automatic transaction submission.</p>
      <div id="deploy-summary" class="deploy-summary">Loading compiled contract artifacts…</div>
      <div class="progress-track"><div id="progress-bar"></div></div>
      <div id="step-title" class="step-title">Waiting for wallet verification</div>
      <div id="step-detail" class="step-detail">Connect the expected founder wallet to unlock the deployment controls.</div>
      <div id="deploy-status" class="status" role="status" aria-live="polite">No deployment transaction has been sent.</div>
      <div class="actions">
        <button id="deploy-next" disabled>Deploy next step</button>
        <button id="reset-progress" class="secondary" disabled>Clear local progress</button>
      </div>
      <p class="notice">Progress is saved only in this browser tab so you can resume after a reload. Contract addresses and transaction hashes are public blockchain data; no wallet secrets are stored.</p>
    </section>
    <footer>Separate development tool · Does not affect the live AUREON game</footer>
  </main>`;

const statusEl = document.querySelector("#status");
const walletEl = document.querySelector("#wallet");
const connectBtn = document.querySelector("#connect");
const disconnectBtn = document.querySelector("#disconnect");
const expectedWalletEl = document.querySelector("#expected-wallet");
const deployBtn = document.querySelector("#deploy-next");
const resetBtn = document.querySelector("#reset-progress");
const deployStatus = document.querySelector("#deploy-status");
const stepTitle = document.querySelector("#step-title");
const stepDetail = document.querySelector("#step-detail");
const progressBar = document.querySelector("#progress-bar");
const deploySummary = document.querySelector("#deploy-summary");

document.querySelector("#plan-network").textContent = AUC_DEPLOYMENT_PLAN.network.name + " · Chain ID " + AUC_DEPLOYMENT_PLAN.network.chainId;
document.querySelector("#plan-supply").textContent = AUC_DEPLOYMENT_PLAN.token.totalSupply + " AUC · " + AUC_DEPLOYMENT_PLAN.token.decimals + " decimals";
document.querySelector("#plan-personal").textContent = AUC_DEPLOYMENT_PLAN.token.personalAllocation + " AUC";
document.querySelector("#plan-reserve").textContent = AUC_DEPLOYMENT_PLAN.token.lockedVaultReserve + " AUC";
AUC_DEPLOYMENT_PLAN.deploymentOrder.forEach((name) => {
  const item = document.createElement("li");
  item.textContent = name;
  document.querySelector("#deployment-order").append(item);
});
AUC_DEPLOYMENT_PLAN.initialReservePolicy.forEach((rule) => {
  const item = document.createElement("li");
  item.textContent = rule;
  document.querySelector("#reserve-policy").append(item);
});
expectedWalletEl.textContent = FOUNDER_ADDRESS;
connectBtn.disabled = true;

function loadProgress() {
  try {
    const value = JSON.parse(sessionStorage.getItem(PROGRESS_KEY) || "null");
    if (value && value.chainId === 11155111 && value.owner?.toLowerCase() === FOUNDER_ADDRESS.toLowerCase()) return value;
  } catch {}
  return { chainId: 11155111, owner: FOUNDER_ADDRESS, contracts: {}, completed: [], hashes: [], pending: null };
}
function saveProgress() {
  sessionStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}
function setStatus(message, kind = "") {
  statusEl.textContent = message;
  statusEl.className = "status " + kind;
}
function setDeployStatus(message, kind = "") {
  deployStatus.textContent = message;
  deployStatus.className = "status " + kind;
}
function renderProgress() {
  const total = 15;
  const count = progress.completed.length;
  progressBar.style.width = Math.round((count / total) * 100) + "%";
  deploySummary.textContent = count === total
    ? "All 15 transactions confirmed. Verify the final on-chain balances before any further use."
    : count + " of 15 transactions confirmed · " + Object.keys(progress.contracts).length + " of 6 contracts deployed";
  resetBtn.disabled = busy || count > 0 || !!progress.pending || progress.hashes.length > 0;
  const next = getNextStep();
  if (progress.pending) {
    stepTitle.textContent = "Transaction pending confirmation";
    stepDetail.textContent = "A transaction hash is already saved. The console will check its receipt before it allows another transaction.";
    deployBtn.textContent = "Resume receipt check";
    deployBtn.disabled = busy || !walletVerified;
    return;
  }
  if (!next) {
    stepTitle.textContent = "Deployment sequence complete";
    stepDetail.textContent = "All six contracts and nine wiring transactions have receipts. Do not configure segment budgets or release tokens.";
    deployBtn.textContent = "Sequence complete";
    deployBtn.disabled = true;
  } else {
    stepTitle.textContent = next.title;
    stepDetail.textContent = next.detail;
    deployBtn.textContent = next.button;
    deployBtn.disabled = busy || !walletVerified || Object.keys(artifacts).length !== 6;
  }
}
let walletVerified = false;

function renderSession(session) {
  if (!session) {
    walletVerified = false;
    walletEl.classList.add("hidden");
    disconnectBtn.classList.add("hidden");
    connectBtn.classList.remove("hidden");
    setStatus("Wallet not connected.");
    renderProgress();
    return;
  }
  const result = inspectWalletSession(session);
  const { address, chain } = result;
  walletEl.classList.remove("hidden");
  disconnectBtn.classList.remove("hidden");
  connectBtn.classList.add("hidden");
  walletEl.replaceChildren();
  const addressLine = document.createElement("code");
  addressLine.textContent = address || "No valid Sepolia account returned";
  const chainLine = document.createElement("span");
  chainLine.textContent = "Session network: " + chain;
  walletEl.append(addressLine, chainLine);
  const messages = {
    "missing-account": "Connected, but no Sepolia account was returned.",
    "multiple-accounts": "Multiple Sepolia accounts returned. Disconnect and connect only the founder wallet.",
    "wrong-network": "Wrong network. Switch to Ethereum Sepolia and reconnect.",
    "invalid-address": "The wallet returned an invalid EVM address.",
    "wrong-wallet": "Wrong wallet connected. The founder address does not match.",
    "address-read-only": "Address read, but the founder wallet is not configured.",
    "founder-wallet-not-configured": "Founder wallet configuration is invalid.",
    "verified": "Founder wallet matches. Ethereum Sepolia connection verified."
  };
  walletVerified = result.status === "verified";
  setStatus(messages[result.status] || "Wallet session could not be verified.", walletVerified ? "success" : "warning");
  renderProgress();
}

function getNextStep() {
  const i = progress.completed.length;
  if (i < 6) {
    const name = ARTIFACT_NAMES[i];
    const details = [
      "Deploy the game treasury segment with the founder as owner.",
      "Deploy the player protection reserve with the founder as owner.",
      "Deploy the isolated jackpot treasury with the founder as owner.",
      "Deploy the company treasury with the founder as owner.",
      "Deploy the main Vault and bind the four previously deployed segment addresses.",
      "Deploy the fixed-supply AUC token: 100,000 AUC to the founder and 99,900,000 AUC to the Vault."
    ];
    return { type: "deploy", name, title: "Step " + (i + 1) + " of 15 · " + name, detail: details[i], button: "Deploy " + name };
  }
  if (i < 15) {
    const config = [
      ["Vault", "configureToken", "treasuryVault", "token"],
      ["Game Treasury", "configureVault", "gameTreasury", "treasuryVault"],
      ["Game Treasury", "configureToken", "gameTreasury", "token"],
      ["Player Protection", "configureVault", "playerProtectionReserve", "treasuryVault"],
      ["Player Protection", "configureToken", "playerProtectionReserve", "token"],
      ["Jackpot Treasury", "configureVault", "jackpotTreasury", "treasuryVault"],
      ["Jackpot Treasury", "configureToken", "jackpotTreasury", "token"],
      ["Company Treasury", "configureVault", "companyTreasury", "treasuryVault"],
      ["Company Treasury", "configureToken", "companyTreasury", "token"]
    ][i - 6];
    return { type: "configure", title: "Step " + (i + 1) + " of 15 · " + config[0] + " " + config[1], detail: "One-time wiring transaction. No AUC is transferred and segment budgets remain disabled.", button: "Configure " + config[0], config };
  }
  return null;
}

async function rpc(method, params = []) {
  if (!walletUi) throw new Error("OKX wallet session is not initialized.");
  // Pass Sepolia explicitly with every request. The chain is already selected
  // in openModal; calling setDefaultChain again can trigger provider lookup
  // before the request is dispatched on some OKX Connect UI sessions.
  return walletUi.request({ method, params }, SEPOLIA_CHAIN, { modals: ["before", "error"] });
}
function padAddress(address) {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) throw new Error("Invalid constructor or configuration address.");
  return address.slice(2).toLowerCase().padStart(64, "0");
}
function constructorArgs(name) {
  const c = progress.contracts;
  if (name === "AureonGameTreasury" || name === "AureonPlayerProtectionReserve" || name === "AureonJackpotTreasury" || name === "AureonCompanyTreasury") return [FOUNDER_ADDRESS];
  if (name === "AureonTreasuryVault") return [FOUNDER_ADDRESS, c.gameTreasury, c.playerProtectionReserve, c.jackpotTreasury, c.companyTreasury];
  if (name === "AureonToken") return [FOUNDER_ADDRESS, c.treasuryVault];
  throw new Error("Unknown contract deployment step.");
}
function contractKey(name) {
  return ({
    AureonGameTreasury: "gameTreasury",
    AureonPlayerProtectionReserve: "playerProtectionReserve",
    AureonJackpotTreasury: "jackpotTreasury",
    AureonCompanyTreasury: "companyTreasury",
    AureonTreasuryVault: "treasuryVault",
    AureonToken: "token"
  })[name];
}
function configurationData(config) {
  const artifact = artifacts[config[0] === "Vault" ? "AureonTreasuryVault" : ({
    "Game Treasury": "AureonGameTreasury",
    "Player Protection": "AureonPlayerProtectionReserve",
    "Jackpot Treasury": "AureonJackpotTreasury",
    "Company Treasury": "AureonCompanyTreasury"
  })[config[0]]];
  const signature = config[1] + "(address)";
  const selector = artifact?.selectors?.[signature];
  if (!selector) throw new Error("Missing verified function selector: " + signature);
  const targetKey = config[3];
  const target = progress.contracts[targetKey];
  return selector + padAddress(target);
}
function formatEth(wei) {
  const whole = wei / 10n ** 18n;
  const fraction = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, 6).replace(/0+$/, "");
  return fraction ? whole.toString() + "." + fraction : whole.toString();
}
function applyConfirmedStep(step, hash, receipt) {
  if (receipt.status !== "0x1") { progress.pending = null; saveProgress(); throw new Error("Transaction reverted on Sepolia. Hash: " + hash); }
  if (step.type === "deploy") {
    if (!receipt.contractAddress || !/^0x[a-fA-F0-9]{40}$/.test(receipt.contractAddress)) throw new Error("Deployment receipt has no contract address.");
    progress.contracts[contractKey(step.name)] = receipt.contractAddress;
  }
  progress.completed.push({ title: step.title, hash, blockNumber: receipt.blockNumber, contractAddress: receipt.contractAddress || null });
  progress.pending = null;
  saveProgress();
}
async function waitForReceipt(hash) {
  for (let i = 0; i < 120; i++) {
    const receipt = await rpc("eth_getTransactionReceipt", [hash]);
    if (receipt) return receipt;
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  throw new Error("Transaction was submitted but no receipt was found yet. Keep this tab open and resume after checking the hash.");
}

async function runNextStep() {
  if (busy || !walletVerified || !walletUi) return;
  const step = getNextStep();
  if (!step) return;
  busy = true;
  deployBtn.disabled = true;
  resetBtn.disabled = true;
  try {
    if (progress.pending) {
      setDeployStatus("Resuming pending transaction " + progress.pending.hash + " — checking its receipt before allowing another send.");
      const receipt = await waitForReceipt(progress.pending.hash);
      applyConfirmedStep(progress.pending.step, progress.pending.hash, receipt);
      setDeployStatus("Pending transaction confirmed on Sepolia · " + progress.pending.hash, "success");
      return;
    }
    const accounts = await rpc("eth_accounts");
    const chainId = await rpc("eth_chainId");
    const from = Array.isArray(accounts) ? accounts[0] : "";
    if (!from || from.toLowerCase() !== FOUNDER_ADDRESS.toLowerCase()) throw new Error("Connected account changed. Reconnect the approved founder wallet.");
    if (BigInt(chainId) !== 11155111n) throw new Error("Wallet network changed. Switch to Ethereum Sepolia before continuing.");

    let to;
    let data;
    if (step.type === "deploy") {
      const artifact = artifacts[step.name];
      if (!artifact?.bytecode || !artifact.bytecode.startsWith("0x")) throw new Error("Compiled bytecode is missing for " + step.name);
      data = artifact.bytecode + constructorArgs(step.name).map(padAddress).join("");
    } else {
      const [, , targetContractKey] = step.config;
      to = progress.contracts[targetContractKey];
      if (!to) throw new Error("Required previously deployed contract address is missing.");
      data = configurationData(step.config);
    }

    // OKX handles fee estimation on supported networks. For contract
    // creation, omit "to"; value, gas and gasPrice are optional. Supplying
    // locally estimated legacy fee fields can conflict with the wallet's
    // EIP-1559 transaction builder and trigger its generic Parameter error.
    const tx = { from, data, value: "0x0", chainId: "0xaa36a7" };
    if (to) tx.to = to;
    setDeployStatus("Estimating gas for " + step.title + "…");
    const estimate = BigInt(await rpc("eth_estimateGas", [tx]));
    const gasLimit = estimate * 120n / 100n;
    tx.gas = "0x" + gasLimit.toString(16);
    const gasPrice = BigInt(await rpc("eth_gasPrice"));
    const estimatedFee = gasLimit * gasPrice;
    const balance = BigInt(await rpc("eth_getBalance", [from, "latest"]));
    if (balance < estimatedFee) throw new Error("Insufficient Sepolia ETH for the estimated gas limit. Current balance: " + formatEth(balance) + " ETH; estimated fee: " + formatEth(estimatedFee) + " ETH.");
    stepDetail.textContent = step.detail + " Estimated gas limit: " + gasLimit.toString() + "; estimated fee at current gas price: " + formatEth(estimatedFee) + " Sepolia ETH. Actual wallet fee can differ.";
    setDeployStatus("Waiting for your OKX approval. No transaction is sent until you confirm in the wallet.");
    const hash = await rpc("eth_sendTransaction", [tx]);
    if (typeof hash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(hash)) throw new Error("Wallet did not return a valid transaction hash.");
    progress.hashes.push(hash);
    progress.pending = { hash, step };
    saveProgress();
    setDeployStatus("Transaction submitted: " + hash + ". Waiting for Sepolia confirmation…");
    const receipt = await waitForReceipt(hash);
    applyConfirmedStep(step, hash, receipt);
    setDeployStatus("Confirmed on Sepolia · " + hash, "success");
    renderProgress();
  } catch (error) {
    const detail = {
      message: error?.message || String(error),
      code: error?.code ?? null,
      data: error?.data ?? null,
      reason: error?.reason ?? null,
      method: error?.method ?? null
    };
    console.error("AUREON deployment request failed", detail, error);
    setDeployStatus(
      (detail.message || "Wallet request failed") +
      (detail.code !== null ? " · code " + detail.code : "") +
      (detail.reason ? " · " + detail.reason : "") +
      (detail.data ? " · details: " + JSON.stringify(detail.data).slice(0, 700) : "") +
      (error?.code === 4001 ? " Wallet request rejected." : ""),
      "warning"
    );
  } finally {
    busy = false;
    renderProgress();
  }
}

deployBtn.addEventListener("click", runNextStep);
resetBtn.addEventListener("click", () => {
  if (busy || progress.completed.length > 0 || progress.pending || progress.hashes.length > 0) return;
  if (!window.confirm("Clear this tab's empty local deployment session?")) return;
  sessionStorage.removeItem(PROGRESS_KEY);
  progress = loadProgress();
  setDeployStatus("Local progress cleared. Existing blockchain transactions are not reversed.");
  renderProgress();
});

async function init() {
  try {
    for (const name of ARTIFACT_NAMES) {
      const response = await fetch("./deployment-artifacts/" + name + ".json", { cache: "no-store" });
      if (!response.ok) throw new Error("Compiled artifact unavailable: " + name);
      artifacts[name] = await response.json();
    }
    deploySummary.textContent = "Six compiled contract artifacts loaded. 15 sequential transactions are available after founder-wallet verification.";
    walletUi = await OKXUniversalConnectUI.init({
      dappMetaData: { name: "AUREON Deployment Console" },
      actionsConfiguration: { modals: ["before", "error"] },
      language: "en_US",
      restoreConnection: false
    });
    walletUi.on("session_update", renderSession);
    walletUi.on("session_delete", () => renderSession(undefined));
    walletUi.on("accountChanged", (session) => { if (session) renderSession(session); });
    // Do not restore a pre-existing WalletConnect session here: it may have been
    // created without the Sepolia rpcMap, leaving the UI provider unable to resolve
    // chain 11155111. Require a fresh openModal handshake with the explicit RPC map.
    renderSession(undefined);
    connectBtn.disabled = false;
  } catch (error) {
    setStatus("Deployment console initialization failed: " + (error?.message || "unknown error"), "warning");
    deploySummary.textContent = "Compiled contract artifacts could not be loaded. No deployment is available.";
    connectBtn.disabled = true;
  }
  renderProgress();
}

connectBtn.addEventListener("click", async () => {
  connectBtn.disabled = true;
  setStatus("Waiting for OKX wallet connection…");
  try {
    const session = await walletUi.openModal({
      namespaces: {
        eip155: {
          chains: [SEPOLIA_CHAIN],
          defaultChain: "11155111",
          // OKX documents numeric keys, while the underlying WalletConnect
          // provider resolves custom RPCs by CAIP-2 key. Supply both forms.
          rpcMap: {
            "11155111": SEPOLIA_RPC_URL,
            "eip155:11155111": SEPOLIA_RPC_URL
          }
        }
      }
    });
    if (session) {
      // Explicitly seed the SDK's per-chain HTTP provider. Its provider layer
      // otherwise may have a valid session but no Sepolia RPC instance.
      walletUi.setDefaultChain(SEPOLIA_CHAIN);
      renderSession(session);
    } else setStatus("Connection was not completed.");
  } catch (error) {
    setStatus("Connection cancelled or failed: " + (error?.message || "unknown error"), "warning");
  } finally {
    connectBtn.disabled = false;
  }
});
disconnectBtn.addEventListener("click", async () => {
  try {
    await walletUi?.disconnect();
    renderSession(undefined);
  } catch (error) {
    setStatus("Disconnect failed: " + (error?.message || "unknown error"), "warning");
  }
});

init();
