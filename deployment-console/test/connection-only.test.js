import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const sourceFiles = readdirSync(new URL("../src/", import.meta.url))
  .filter((file) => file.endsWith(".js"))
  .map((file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8"));
const source = sourceFiles.join("\n");

test("deployment requires an explicit click for every individual transaction", () => {
  assert.match(source, /deployBtn\.addEventListener\("click", runNextStep\)/);
  assert.match(source, /eth_sendTransaction/);
  assert.match(source, /await rpc\("eth_sendTransaction", \[tx\]\)/);
  assert.match(source, /Waiting for your OKX approval/);
  assert.doesNotMatch(source, /for\s*\([^)]*eth_sendTransaction/);
});

test("OKX receives a minimal contract-creation transaction and estimates fees itself", () => {
  assert.match(source, /const tx = \{ from, data \}/);
  assert.doesNotMatch(source, /tx\.gas =/);
  assert.doesNotMatch(source, /tx\.gasPrice =/);
  assert.match(source, /eth_estimateGas/);
});

test("no private key, seed phrase, or unattended signing is used", () => {
  for (const forbidden of ["privateKey", "mnemonic", "seedPhrase", "personal_sign", "eth_signTypedData", "openModalAndSign"]) {
    assert.equal(source.includes(forbidden), false, `unexpected signing secret or unattended signature API: ${forbidden}`);
  }
  assert.match(source, /walletUi\.request/);
});

test("deployment is locked to the configured founder and Sepolia before every send", () => {
  assert.match(source, /result\.status === "verified"/);
  assert.match(source, /from\.toLowerCase\(\) !== FOUNDER_ADDRESS\.toLowerCase\(\)/);
  assert.match(source, /BigInt\(chainId\) !== 11155111n/);
  assert.match(source, /SEPOLIA_CHAIN/);
});

test("deployment progress is persisted locally after receipts, without storing secrets", () => {
  assert.match(source, /sessionStorage\.setItem\(PROGRESS_KEY/);
  assert.match(source, /progress\.completed\.push/);
  assert.match(source, /eth_getTransactionReceipt/);
  assert.doesNotMatch(source, /localStorage\.setItem/);
});

test("six contracts and one-at-a-time 15 step sequence are explicit", () => {
  assert.equal((source.match(/"Aureon(?:GameTreasury|PlayerProtectionReserve|JackpotTreasury|CompanyTreasury|TreasuryVault|Token)"/g) || []).length >= 6, true);
  assert.match(source, /if \(i < 6\)/);
  assert.match(source, /if \(i < 15\)/);
  assert.match(source, /configureToken/);
  assert.match(source, /configureVault/);
});

test("founder wallet configuration is rendered as text, not interpolated HTML", () => {
  assert.match(source, /expectedWalletEl\.textContent = FOUNDER_ADDRESS/);
  assert.doesNotMatch(source, /<code>\$\{FOUNDER_ADDRESS/);
});

test("restored sessions cannot bypass the Sepolia RPC map handshake", () => {
  assert.match(source, /restoreConnection: false/);
  assert.match(source, /"11155111": SEPOLIA_RPC_URL/);
  assert.match(source, /"eip155:11155111": SEPOLIA_RPC_URL/);
  assert.match(source, /walletUi\.setDefaultChain\(SEPOLIA_CHAIN\)/);
  assert.match(source, /fresh openModal handshake with the explicit RPC map/);
  assert.doesNotMatch(source, /walletUi\.setDefaultChain\(SEPOLIA_CHAIN, SEPOLIA_RPC_URL\)/);
  assert.match(source, /walletUi\.request\(\{ method, params \}, SEPOLIA_CHAIN/);
  assert.match(source, /walletUi\.request\(\{ method, params \}, SEPOLIA_CHAIN, \{ modals: \["before", "error"\] \}\)/);
});
