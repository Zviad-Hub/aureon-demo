import test from "node:test";
import assert from "node:assert/strict";
import { AUC_DEPLOYMENT_PLAN as plan } from "../src/deployment-plan.js";

test("pins the AUC deployment to Sepolia and the fixed 100m supply", () => {
  assert.equal(plan.network.chainId, 11155111);
  assert.equal(plan.token.totalSupply, "100000000");
  assert.equal(plan.token.personalAllocation, "100000");
  assert.equal(plan.token.lockedVaultReserve, "99900000");
  assert.equal(BigInt(plan.token.personalAllocation) + BigInt(plan.token.lockedVaultReserve), BigInt(plan.token.totalSupply));
});

test("deploys the four segments before Vault and token", () => {
  assert.deepEqual(plan.deploymentOrder, [
    "AureonGameTreasury",
    "AureonPlayerProtectionReserve",
    "AureonJackpotTreasury",
    "AureonCompanyTreasury",
    "AureonTreasuryVault",
    "AureonToken"
  ]);
  assert.ok(plan.deploymentOrder.indexOf("AureonTreasuryVault") < plan.deploymentOrder.indexOf("AureonToken"));
});

test("keeps the reserve locked and all operational funding paths disabled initially", () => {
  assert.equal(plan.initialReservePolicy.length, 4);
  assert.match(plan.initialReservePolicy.join(" "), /Do not configure segment budgets/);
  assert.match(plan.initialReservePolicy.join(" "), /Do not enable deposits or withdrawals/);
});

test("lists every one-time reciprocal token and Vault binding", () => {
  assert.equal(plan.postDeploymentWiring.length, 9);
  assert.ok(plan.postDeploymentWiring.includes("Vault.configureToken(token)"));
});
