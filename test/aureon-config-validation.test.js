"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { keccak256, toUtf8Bytes } = require("ethers");
const { canonicalize, validateGameConfig } = require("../scripts/aureon-config-validation");

function config() {
  return {
    schemaVersion: 1,
    gameId: "vault-slots",
    gameVersion: 1,
    currency: { symbol: "AUC", decimals: 18 },
    stake: {
      minBaseUnits: "1000000000000000000",
      maxBaseUnits: "5000000000000000000",
      allowedBaseUnits: ["1000000000000000000", "5000000000000000000"]
    },
    symbols: ["A", "B"],
    reels: [["A", "B"], ["A", "B"], ["A", "B"], ["A", "B"], ["A", "B"]],
    evaluator: { model: "fixed-paylines", id: "aureon-evaluator", version: 1 },
    randomness: { protocolId: "UNSELECTED", protocolVersion: "UNSELECTED", stopMappingVersion: "v1" },
    paytable: { version: "DRAFT", entries: [{ symbol: "A", awardBaseUnits: "0", source: "GAME" }] },
    features: { rules: [], maxTotalSteps: 1 },
    payout: { denomination: "AUC_BASE_UNITS", roundingRuleId: "UNAPPROVED", multiplierScale: "10000" }
  };
}

describe("AUREON game config validator", () => {
  it("creates an EVM-compatible Keccak-256 hash over canonical JSON", () => {
    const input = config();
    const result = validateGameConfig(input);
    assert.equal(result.configHash, keccak256(toUtf8Bytes(canonicalize(input))));
    assert.match(result.configHash, /^0x[0-9a-f]{64}$/);
  });

  it("is independent of object key insertion order", () => {
    const input = config();
    const reversed = Object.fromEntries(Object.entries(input).reverse());
    assert.equal(validateGameConfig(input).configHash, validateGameConfig(reversed).configHash);
  });

  it("preserves meaningful array order", () => {
    const input = config();
    const before = validateGameConfig(input).configHash;
    input.reels[0].reverse();
    assert.notEqual(validateGameConfig(input).configHash, before);
  });

  it("marks draft placeholders as not release-ready", () => {
    const result = validateGameConfig(config());
    assert.equal(result.releaseReady, false);
    assert.ok(result.releaseBlockers.length > 0);
  });

  it("rejects wrong reel count, duplicate stakes and out-of-range stakes", () => {
    const wrongReels = config();
    wrongReels.reels.pop();
    assert.throws(() => validateGameConfig(wrongReels), /exactly five/);
    const duplicate = config();
    duplicate.stake.allowedBaseUnits.push(duplicate.stake.allowedBaseUnits[0]);
    assert.throws(() => validateGameConfig(duplicate), /unique/);
    const outside = config();
    outside.stake.allowedBaseUnits.push("6000000000000000000");
    assert.throws(() => validateGameConfig(outside), /within min\/max/);
  });

  it("rejects unsafe floating-point monetary or probability values", () => {
    const input = config();
    input.paytable.entries[0].multiplierNumerator = 1.5;
    assert.throws(() => validateGameConfig(input), /non-integer or unsafe number/);
  });

  it("rejects unknown fields and undeclared symbol references", () => {
    const unknown = config();
    unknown.unreviewedOverride = true;
    assert.throws(() => validateGameConfig(unknown), /unknown field/);
    const missingSymbol = config();
    missingSymbol.paytable.entries[0].symbol = "NOT_REGISTERED";
    assert.throws(() => validateGameConfig(missingSymbol), /undeclared symbol/);
  });

  it("fails closed on incomplete paytable entries and undefined feature-rule schemas", () => {
    const emptyEntry = config();
    emptyEntry.paytable.entries[0] = {};
    assert.throws(() => validateGameConfig(emptyEntry), /exactly one of symbol, symbols or trigger/);

    const incompleteMultiplier = config();
    incompleteMultiplier.paytable.entries[0] = {
      symbol: "A",
      multiplierNumerator: "2",
      source: "GAME"
    };
    assert.throws(() => validateGameConfig(incompleteMultiplier), /numerator and denominator must be supplied together/);

    const unversionedFeature = config();
    unversionedFeature.features.rules = [{ trigger: "BONUS", payout: "unbounded" }];
    assert.throws(() => validateGameConfig(unversionedFeature), /must be empty in schema v1/);
  });

  it("requires matching independent release evidence and no draft placeholders", () => {
    const input = config();
    input.randomness = { protocolId: "vrf-candidate", protocolVersion: "2.5", stopMappingVersion: "v1" };
    input.paytable.version = "1";
    input.payout.roundingRuleId = "floor-base-units-v1";
    const first = validateGameConfig(input);
    assert.equal(first.releaseReady, false);
    const evidence = {
      status: "APPROVED",
      configHash: first.configHash,
      reviewer: "independent-reviewer",
      reviewDate: "2026-12-14",
      maximumExposureArtifactHash: "0x" + "a".repeat(64),
      independentReproduction: true
    };
    const approvedShape = validateGameConfig(input, evidence);
    assert.equal(approvedShape.releaseEvidenceComplete, true);
    assert.equal(approvedShape.releaseReady, false);
    evidence.configHash = "0x" + "b".repeat(64);
    assert.equal(validateGameConfig(input, evidence).releaseEvidenceComplete, false);
    assert.equal(validateGameConfig(input, evidence).releaseReady, false);
  });

  it("rejects missing finite feature bounds and malformed integer strings", () => {
    const noBound = config();
    noBound.features.maxTotalSteps = 0;
    assert.throws(() => validateGameConfig(noBound), /positive safe integer/);
    const malformed = config();
    malformed.stake.minBaseUnits = "01";
    assert.throws(() => validateGameConfig(malformed), /canonical decimal/);
  });
});
