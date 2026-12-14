import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const sourceFiles = readdirSync(new URL("../src/", import.meta.url))
  .filter((file) => file.endsWith(".js"))
  .map((file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8"));
const source = sourceFiles.join("\n");

test("every console source file remains connection-only with no signing or transaction APIs", () => {
  for (const forbidden of [
    "openModalAndSign",
    "eth_sendTransaction",
    "personal_sign",
    "eth_sign",
    "eth_signTypedData",
    "wallet_sendCalls",
    "signMessage",
    "signTypedData",
    ".request(",
    ".sendTransaction(",
    ".approve(",
    ".deploy("
  ]) {
    assert.equal(source.includes(forbidden), false, `unexpected transaction capability: ${forbidden}`);
  }
  assert.match(source, /\.openModal\(/);
});

test("OKX initialization supplies the documented lower-camel-case dappMetaData option", () => {
  assert.match(source, /dappMetaData:\s*\{/);
  assert.match(source, /name:\s*"AUREON Deployment Console"/);
  assert.doesNotMatch(source, /DAppMetaData\s*:/);
});

test("connect control stays disabled until the OKX SDK initializes", () => {
  assert.match(source, /connectBtn\.disabled = true;/);
  assert.match(source, /else connectBtn\.disabled = false;/);
});

test("founder wallet configuration is rendered as text, not interpolated HTML", () => {
  assert.match(source, /expectedWalletEl\.textContent = FOUNDER_ADDRESS/);
  assert.doesNotMatch(source, /<code>\$\{FOUNDER_ADDRESS/);
});

test("read-only OKX connection can be tested before a founder address is configured", () => {
  assert.match(source, /address-read-only/);
  assert.doesNotMatch(source, /if \(!\/^0x\[a-fA-F0-9\]\{40\}\$\/.test\(FOUNDER_ADDRESS\)\)/);
});
