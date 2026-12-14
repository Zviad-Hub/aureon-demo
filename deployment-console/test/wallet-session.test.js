import test from "node:test";
import assert from "node:assert/strict";
import { inspectWalletSession, SEPOLIA_CHAIN } from "../src/wallet-session.js";

const founder = "0x1111111111111111111111111111111111111111";
const session = (accounts, chains = [SEPOLIA_CHAIN]) => ({
  namespaces: { eip155: { accounts, chains } }
});

test("accepts the explicitly configured founder address on Sepolia", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:${founder}`]), founder);
  assert.equal(result.status, "verified");
  assert.equal(result.address, founder);
});

test("allows address and chain inspection without treating it as founder verification", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:${founder}`]), "");
  assert.equal(result.status, "address-read-only");
  assert.equal(result.address, founder);
});

test("rejects a different wallet address", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:0x0000000000000000000000000000000000000001`]), founder);
  assert.equal(result.status, "wrong-wallet");
});

test("rejects a non-Sepolia network", () => {
  const result = inspectWalletSession(session(["eip155:1:0x0000000000000000000000000000000000000001"], ["eip155:1"]), founder);
  assert.equal(result.status, "wrong-network");
});

test("rejects malformed addresses", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:0x1234`]), founder);
  assert.equal(result.status, "invalid-address");
});

test("does not verify a session without an account", () => {
  const result = inspectWalletSession(session([]), founder);
  assert.equal(result.status, "missing-account");
});

test("rejects an inconsistent session that declares Mainnet while an account string claims Sepolia", () => {
  const result = inspectWalletSession(session([SEPOLIA_CHAIN + ":" + founder], ["eip155:1"]), founder);
  assert.equal(result.status, "wrong-network");
});

test("fails closed when the wallet session exposes multiple Sepolia accounts", () => {
  const other = "0x0000000000000000000000000000000000000001";
  const result = inspectWalletSession(session([SEPOLIA_CHAIN + ":" + founder, SEPOLIA_CHAIN + ":" + other]), founder);
  assert.equal(result.status, "multiple-accounts");
  assert.equal(result.address, "");
});
