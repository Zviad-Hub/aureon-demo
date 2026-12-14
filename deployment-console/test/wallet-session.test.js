import test from "node:test";
import assert from "node:assert/strict";
import { inspectWalletSession, SEPOLIA_CHAIN, FOUNDER_ADDRESS } from "../src/wallet-session.js";

const session = (accounts, chains = [SEPOLIA_CHAIN]) => ({
  namespaces: { eip155: { accounts, chains } }
});

test("accepts the expected founder address on Sepolia", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:${FOUNDER_ADDRESS}`]));
  assert.equal(result.status, "verified");
  assert.equal(result.address, FOUNDER_ADDRESS);
});

test("rejects a different wallet address", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:0x0000000000000000000000000000000000000001`]));
  assert.equal(result.status, "wrong-wallet");
});

test("rejects a non-Sepolia network", () => {
  const result = inspectWalletSession(session(["eip155:1:0x0000000000000000000000000000000000000001"], ["eip155:1"]));
  assert.equal(result.status, "wrong-network");
});

test("rejects malformed addresses", () => {
  const result = inspectWalletSession(session([`${SEPOLIA_CHAIN}:0x1234`]));
  assert.equal(result.status, "invalid-address");
});

test("does not verify a session without an account", () => {
  const result = inspectWalletSession(session([]));
  assert.equal(result.status, "missing-account");
});

test("rejects an inconsistent session that declares Mainnet while an account string claims Sepolia", () => {
  const result = inspectWalletSession(
    session([SEPOLIA_CHAIN + ":" + FOUNDER_ADDRESS], ["eip155:1"])
  );
  assert.equal(result.status, "wrong-network");
});


test("fails closed when the wallet session exposes multiple Sepolia accounts", () => {
  const other = "0x0000000000000000000000000000000000000001";
  const result = inspectWalletSession(
    session([SEPOLIA_CHAIN + ":" + FOUNDER_ADDRESS, SEPOLIA_CHAIN + ":" + other])
  );
  assert.equal(result.status, "multiple-accounts");
  assert.equal(result.address, "");
});
