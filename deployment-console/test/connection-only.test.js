import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");

test("connection-only console never invokes signing or transaction APIs", () => {
  for (const forbidden of [
    "openModalAndSign",
    "eth_sendTransaction",
    "personal_sign",
    "wallet_addEthereumChain",
    ".request(",
    ".sendTransaction(",
    ".approve(",
    ".deploy("
  ]) {
    assert.equal(source.includes(forbidden), false, `unexpected transaction capability: ${forbidden}`);
  }
  assert.match(source, /\.openModal\(/);
});

test("connect control stays disabled until the OKX SDK initializes", () => {
  assert.match(source, /connectBtn\.disabled = true;/);
  assert.match(source, /else connectBtn\.disabled = false;/);
});
