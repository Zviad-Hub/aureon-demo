"use strict";

const { keccak256, toUtf8Bytes } = require("ethers");

const DECIMAL = /^(0|[1-9][0-9]*)$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLACEHOLDERS = new Set(["UNSELECTED", "UNAPPROVED", "DRAFT", "TBD"]);
const ROOT_KEYS = ["schemaVersion", "gameId", "gameVersion", "currency", "stake", "symbols", "reels", "evaluator", "randomness", "paytable", "features", "payout"];
const KEYS = {
  currency: ["symbol", "decimals"],
  stake: ["minBaseUnits", "maxBaseUnits", "allowedBaseUnits"],
  evaluator: ["model", "id", "version"],
  randomness: ["protocolId", "protocolVersion", "stopMappingVersion"],
  paytable: ["version", "entries"],
  payout: ["denomination", "roundingRuleId", "multiplierScale"],
  features: ["rules", "maxTotalSteps"],
  paytableEntry: ["symbol", "symbols", "trigger", "awardBaseUnits", "multiplierNumerator", "multiplierDenominator", "minMatch", "maxMatch", "source"]
};

function invalid(message) {
  throw new TypeError("invalid AUREON game config: " + message);
}
function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function object(value, name) {
  if (!isPlainObject(value)) invalid(name + " must be a plain object");
}
function exactKeys(value, allowed, name) {
  const unknown = Object.keys(value).filter(key => !allowed.includes(key));
  if (unknown.length) invalid(name + " contains unknown field(s): " + unknown.join(", "));
}
function text(value, name) {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value) {
    invalid(name + " must be a non-empty trimmed string");
  }
}
function positiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) invalid(name + " must be a positive safe integer");
}
function baseUnits(value, name, allowZero = false) {
  if (typeof value !== "string" || !DECIMAL.test(value) || (!allowZero && value === "0")) {
    invalid(name + " must be a canonical decimal integer string in base units");
  }
  return BigInt(value);
}
function validateJson(value, path = "config") {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) invalid(path + " contains a non-integer or unsafe number");
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => validateJson(item, path + "[" + i + "]"));
    return;
  }
  if (!isPlainObject(value)) invalid(path + " contains a non-JSON value");
  for (const [key, child] of Object.entries(value)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) invalid(path + " contains a forbidden key");
    validateJson(child, path + "." + key);
  }
}
function canonicalize(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalize).join(",") + "]";
  if (isPlainObject(value)) {
    return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonicalize(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}
function collectPlaceholders(value, path = "config", out = []) {
  if (typeof value === "string") {
    if (PLACEHOLDERS.has(value)) out.push(path + "=" + value);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => collectPlaceholders(v, path + "[" + i + "]", out));
  } else if (isPlainObject(value)) {
    for (const [k, v] of Object.entries(value)) collectPlaceholders(v, path + "." + k, out);
  }
  return out;
}
function validateSymbolReferences(value, registry, path = "config") {
  if (Array.isArray(value)) {
    value.forEach((v, i) => validateSymbolReferences(v, registry, path + "[" + i + "]"));
  } else if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (key === "symbol") {
        text(child, path + ".symbol");
        if (!registry.has(child)) invalid(path + ".symbol references undeclared symbol " + child);
      } else if (key === "symbols") {
        if (!Array.isArray(child) || child.length === 0) invalid(path + ".symbols must be a non-empty array");
        child.forEach((symbol, i) => {
          text(symbol, path + ".symbols[" + i + "]");
          if (!registry.has(symbol)) invalid(path + ".symbols references undeclared symbol " + symbol);
        });
      } else {
        validateSymbolReferences(child, registry, path + "." + key);
      }
    }
  }
}
function validateReleaseEvidence(evidence, configHash) {
  if (!evidence) return ["releaseEvidence is missing"];
  object(evidence, "releaseEvidence");
  const allowed = ["status", "configHash", "reviewer", "reviewDate", "maximumExposureArtifactHash", "independentReproduction"];
  exactKeys(evidence, allowed, "releaseEvidence");
  const blockers = [];
  if (evidence.status !== "APPROVED") blockers.push("releaseEvidence.status must be APPROVED");
  if (evidence.configHash !== configHash) blockers.push("releaseEvidence.configHash must match canonical config hash");
  if (typeof evidence.reviewer !== "string" || !evidence.reviewer.trim()) blockers.push("releaseEvidence.reviewer is required");
  if (typeof evidence.reviewDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(evidence.reviewDate)) blockers.push("releaseEvidence.reviewDate must be YYYY-MM-DD");
  if (typeof evidence.maximumExposureArtifactHash !== "string" || !/^0x[0-9a-f]{64}$/.test(evidence.maximumExposureArtifactHash)) blockers.push("releaseEvidence.maximumExposureArtifactHash is required");
  if (evidence.independentReproduction !== true) blockers.push("independentReproduction must be true");
  return blockers;
}
function validateGameConfig(config, releaseEvidence = null) {
  object(config, "root");
  exactKeys(config, ROOT_KEYS, "root");
  validateJson(config);
  if (config.schemaVersion !== 1) invalid("schemaVersion must equal 1");
  if (typeof config.gameId !== "string" || !SLUG.test(config.gameId)) invalid("gameId must be a lowercase slug");
  positiveInteger(config.gameVersion, "gameVersion");

  object(config.currency, "currency"); exactKeys(config.currency, KEYS.currency, "currency");
  if (config.currency.symbol !== "AUC" || config.currency.decimals !== 18) invalid("currency must be AUC with 18 decimals");

  object(config.stake, "stake"); exactKeys(config.stake, KEYS.stake, "stake");
  const min = baseUnits(config.stake.minBaseUnits, "stake.minBaseUnits");
  const max = baseUnits(config.stake.maxBaseUnits, "stake.maxBaseUnits");
  if (min > max) invalid("stake min must not exceed max");
  if (!Array.isArray(config.stake.allowedBaseUnits) || config.stake.allowedBaseUnits.length === 0) invalid("stake.allowedBaseUnits must be a non-empty array");
  const seen = new Set();
  for (const [i, value] of config.stake.allowedBaseUnits.entries()) {
    const amount = baseUnits(value, "stake.allowedBaseUnits[" + i + "]");
    if (amount < min || amount > max) invalid("allowed stake must be within min/max");
    if (seen.has(value)) invalid("allowed stake values must be unique");
    seen.add(value);
  }

  if (!Array.isArray(config.symbols) || config.symbols.length === 0) invalid("symbols must be a non-empty declared symbol registry");
  const registry = new Set();
  config.symbols.forEach((symbol, i) => {
    text(symbol, "symbols[" + i + "]");
    if (registry.has(symbol)) invalid("symbols must be unique");
    registry.add(symbol);
  });
  if (!Array.isArray(config.reels) || config.reels.length !== 5) invalid("reels must contain exactly five strips");
  config.reels.forEach((reel, i) => {
    if (!Array.isArray(reel) || reel.length === 0) invalid("reel " + i + " must be non-empty");
    reel.forEach((symbol, j) => {
      text(symbol, "reels[" + i + "][" + j + "]");
      if (!registry.has(symbol)) invalid("reels[" + i + "][" + j + "] references undeclared symbol " + symbol);
    });
  });

  object(config.evaluator, "evaluator"); exactKeys(config.evaluator, KEYS.evaluator, "evaluator");
  text(config.evaluator.model, "evaluator.model"); text(config.evaluator.id, "evaluator.id");
  positiveInteger(config.evaluator.version, "evaluator.version");

  object(config.randomness, "randomness"); exactKeys(config.randomness, KEYS.randomness, "randomness");
  text(config.randomness.protocolId, "randomness.protocolId");
  text(config.randomness.protocolVersion, "randomness.protocolVersion");
  text(config.randomness.stopMappingVersion, "randomness.stopMappingVersion");

  object(config.paytable, "paytable"); exactKeys(config.paytable, KEYS.paytable, "paytable");
  text(config.paytable.version, "paytable.version");
  if (!Array.isArray(config.paytable.entries) || config.paytable.entries.length === 0) invalid("paytable.entries must be a non-empty array");
  config.paytable.entries.forEach((entry, i) => {
    const name = "paytable.entries[" + i + "]";
    object(entry, name);
    exactKeys(entry, KEYS.paytableEntry, name);

    const triggerCount = ["symbol", "symbols", "trigger"].filter(key => Object.prototype.hasOwnProperty.call(entry, key)).length;
    if (triggerCount !== 1) invalid(name + " must define exactly one of symbol, symbols or trigger");
    if (entry.trigger !== undefined) text(entry.trigger, name + ".trigger");

    const hasFixedAward = Object.prototype.hasOwnProperty.call(entry, "awardBaseUnits");
    const hasMultiplierNumerator = Object.prototype.hasOwnProperty.call(entry, "multiplierNumerator");
    const hasMultiplierDenominator = Object.prototype.hasOwnProperty.call(entry, "multiplierDenominator");
    if (hasFixedAward === (hasMultiplierNumerator || hasMultiplierDenominator)) {
      invalid(name + " must define either one fixed award or a complete multiplier pair");
    }
    if (hasMultiplierNumerator !== hasMultiplierDenominator) {
      invalid(name + " multiplier numerator and denominator must be supplied together");
    }
    if (hasFixedAward) baseUnits(entry.awardBaseUnits, name + ".awardBaseUnits", true);
    if (hasMultiplierNumerator) {
      baseUnits(entry.multiplierNumerator, name + ".multiplierNumerator", true);
      baseUnits(entry.multiplierDenominator, name + ".multiplierDenominator");
    }

    if ((entry.minMatch === undefined) !== (entry.maxMatch === undefined)) {
      invalid(name + " minMatch and maxMatch must be supplied together");
    }
    if (entry.minMatch !== undefined) {
      positiveInteger(entry.minMatch, name + ".minMatch");
      positiveInteger(entry.maxMatch, name + ".maxMatch");
      if (entry.minMatch > entry.maxMatch) invalid(name + " minMatch must not exceed maxMatch");
    }
    if (entry.source === undefined) invalid(name + ".source is required");
    text(entry.source, name + ".source");
  });

  object(config.features, "features"); exactKeys(config.features, KEYS.features, "features");
  if (!Array.isArray(config.features.rules)) invalid("features.rules must be an array");
  positiveInteger(config.features.maxTotalSteps, "features.maxTotalSteps");
  // Schema v1 deliberately supports no feature-rule objects until their exact
  // canonical shape and finite transition semantics are specified.
  if (config.features.rules.length !== 0) {
    invalid("features.rules must be empty in schema v1; feature rules require a separately versioned schema");
  }
  validateSymbolReferences({ paytable: config.paytable.entries }, registry);

  object(config.payout, "payout"); exactKeys(config.payout, KEYS.payout, "payout");
  text(config.payout.denomination, "payout.denomination");
  text(config.payout.roundingRuleId, "payout.roundingRuleId");
  baseUnits(config.payout.multiplierScale, "payout.multiplierScale");

  const canonicalJson = canonicalize(config);
  const configHash = keccak256(toUtf8Bytes(canonicalJson));
  const releaseBlockers = collectPlaceholders(config);
  releaseBlockers.push(...validateReleaseEvidence(releaseEvidence, configHash));
  return Object.freeze({
    canonicalJson,
    configHash,
    releaseEvidenceComplete: validateReleaseEvidence(releaseEvidence, configHash).length === 0,
    releaseReady: false,
    releaseBlockers: Object.freeze(releaseBlockers),
    note: "Structural validation and supplied evidence completeness are not an authenticated approval, security audit, or deployment authorization."
  });
}

module.exports = { canonicalize, validateGameConfig };
