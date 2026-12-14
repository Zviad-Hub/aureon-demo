import { OKXUniversalConnectUI } from "@okxconnect/ui";
import { inspectWalletSession, SEPOLIA_CHAIN, FOUNDER_ADDRESS } from "./wallet-session.js";
import "./style.css";
const app = document.querySelector("#app");

let walletUi;
app.innerHTML = `
  <main class="shell">
    <header><div class="mark">A</div><div><p class="eyebrow">AUREON • TOKEN FOUNDATION</p><h1>Deployment Console</h1></div></header>
    <section class="panel">
      <div class="tag"><span class="pulse"></span> TESTNET ONLY</div>
      <h2>Connect your OKX wallet</h2>
      <p class="intro">First we verify the wallet address and Sepolia network. This screen does not request a signature, token approval, or transaction.</p>
      <div class="detail"><span>Required network</span><strong>Ethereum Sepolia · Chain ID 11155111</strong></div>
      <div class="detail"><span>Expected owner wallet</span><code id="expected-wallet"></code></div>
      <div id="status" class="status" role="status" aria-live="polite">Wallet not connected.</div>
      <div id="wallet" class="wallet hidden"></div>
      <div class="actions">
        <button id="connect">Connect OKX Wallet</button>
        <button id="disconnect" class="secondary hidden">Disconnect</button>
      </div>
      <p class="notice">Connection only. No funds move. Never enter a recovery phrase or private key here.</p>
    </section>
    <footer>Separate development tool · Does not affect the live AUREON game</footer>
  </main>`;

const statusEl = document.querySelector("#status");
const walletEl = document.querySelector("#wallet");
const connectBtn = document.querySelector("#connect");
const disconnectBtn = document.querySelector("#disconnect");
const expectedWalletEl = document.querySelector("#expected-wallet");
expectedWalletEl.textContent = FOUNDER_ADDRESS || "Not configured — separate personal wallet required";
// Keep the button disabled until the SDK has initialized successfully.
connectBtn.disabled = true;

function setStatus(message, kind = "") {
  statusEl.textContent = message;
  statusEl.className = "status " + kind;
}

function renderSession(session) {
  if (!session) {
    walletEl.classList.add("hidden");
    disconnectBtn.classList.add("hidden");
    connectBtn.classList.remove("hidden");
    setStatus("Wallet not connected.");
    return;
  }
  const result = inspectWalletSession(session);
  const { address, chain } = result;
  walletEl.classList.remove("hidden");
  disconnectBtn.classList.remove("hidden");
  connectBtn.classList.add("hidden");
  walletEl.innerHTML = "";
  const addressLine = document.createElement("code");
  addressLine.textContent = address || "No valid Sepolia account returned";
  const chainLine = document.createElement("span");
  chainLine.textContent = "Session network: " + chain;
  walletEl.append(addressLine, chainLine);

  const messages = {
    "missing-account": "Connected, but no Sepolia account was returned. No deployment actions are available.",
    "multiple-accounts": "Multiple Sepolia accounts were returned. Disconnect and connect only the approved founder wallet.",
    "wrong-network": "Wrong network connected. Switch to Ethereum Sepolia and reconnect.",
    "invalid-address": "The wallet returned an invalid EVM address. No deployment actions are available.",
    "wrong-wallet": "Wrong wallet connected. Expected founder address does not match. Disconnect and choose the correct OKX account.",
    "address-read-only": "OKX address and Sepolia network detected. Founder wallet is not configured yet; this is read-only connection testing only.",
    "founder-wallet-not-configured": "Founder wallet configuration is invalid. No deployment actions are available.",
    "verified": "Wallet address matches. Sepolia connection verified. No transaction has been sent."
  };
  setStatus(messages[result.status] || "Wallet session could not be verified.", result.status === "verified" ? "success" : "warning");
}

async function init() {
  try {
    walletUi = await OKXUniversalConnectUI.init({
      DAppMetaData: { name: "AUREON Deployment Console" },
      actionsConfiguration: { modals: ["before", "error"] },
      language: "en_US",
      restoreConnection: true
    });
    walletUi.on("session_update", renderSession);
    walletUi.on("session_delete", () => renderSession(undefined));
    walletUi.on("accountChanged", (session) => {
      if (session) renderSession(session);
    });
    const restored = walletUi.session;
    if (restored?.namespaces) renderSession(restored);
    else connectBtn.disabled = false;
  } catch (error) {
    setStatus("OKX Connect could not initialize: " + (error?.message || "unknown error"), "warning");
    connectBtn.disabled = true;
  }
}

connectBtn.addEventListener("click", async () => {
  connectBtn.disabled = true;
  setStatus("Waiting for OKX wallet connection…");
  try {
    const session = await walletUi.openModal({
      namespaces: {
        eip155: {
          chains: [SEPOLIA_CHAIN],
          defaultChain: "11155111"
        }
      }
    });
    if (session) renderSession(session);
    else setStatus("Connection was not completed.");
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
