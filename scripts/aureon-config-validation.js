"use strict";

const { keccak256, toUtf8Bytes } = require("ethers");

const DECIMAL = /^(0|[1-9][0-9]*)$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLACEHOLDERS = new Set(["UNSELECTED", "UNAPPROVED", "DRAFT", "TBD"]);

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
function validateGameConfig(config) {
  object(config, "root");
  validateJson(config);
  if (config.schemaVersion !== 1) invalid("schemaVersion must equal 1");
  if (typeof config.gameId !== "string" || !SLUG.test(config.gameId)) invalid("gameId must be a lowercase slug");
  positiveInteger(config.gameVersion, "gameVersion");

  object(config.currency, "currency");
  if (config.currency.symbol !== "AUC" || config.currency.decimals !== 18) {
    invalid("currency must be AUC with 18 decimals");
  }

  object(config.stake, "stake");
  const min = baseUnits(config.stake.minBaseUnits, "stake.minBaseUnits");
  const max = baseUnits(config.stake.maxBaseUnits, "stake.maxBaseUnits");
  if (min > max) invalid("stake min must not exceed max");
  if (!Array.isArray(config.stake.allowedBaseUnits) || config.stake.allowedBaseUnits.length === 0) {
    invalid("stake.allowedBaseUnits must be a non-empty array");
  }
  const seen = new Set();
  for (const [i, value] of config.stake.allowedBaseUnits.entries()) {
    const amount = baseUnits(value, "stake.allowedBaseUnits[" + i + "]");
    if (amount < min || amount > max) invalid("allowed stake must be within min/max");
    if (seen.has(value)) invalid("allowed stake values must be unique");
    seen.add(value);
  }

  if (!Array.isArray(config.reels) || config.reels.length !== 5) invalid("reels must contain exactly five strips");
  config.reels.forEach((reel, i) => {
    if (!Array.isArray(reel) || reel.length === 0) invalid("reel " + i + " must be non-empty");
    reel.forEach((symbol, j) => text(symbol, "reels[" + i + "][" + j + "]"));
  });

  object(config.evaluator, "evaluator");
  text(config.evaluator.model, "evaluator.model");
  text(config.evaluator.id, "evaluator.id");
  positiveInteger(config.evaluator.version, "evaluator.version");

  object(config.randomness, "randomness");
  text(config.randomness.protocolId, "randomness.protocolId");
  text(config.randomness.protocolVersion, "randomness.protocolVersion");
  text(config.randomness.stopMappingVersion, "randomness.stopMappingVersion");

  object(config.paytable, "paytable");
  text(config.paytable.version, "paytable.version");
  if (!Array.isArray(config.paytable.entries) || config.paytable.entries.length === 0) {
    invalid("paytable.entries must be a non-empty array");
  }

  object(config.features, "features");
  if (!Array.isArray(config.features.rules)) invalid("features.rules must be an array");
  positiveInteger(config.features.maxTotalSteps, "features.maxTotalSteps");

  object(config.payout, "payout");
  text(config.payout.denomination, "payout.denomination");
  text(config.payout.roundingRuleId, "payout.roundingRuleId");
  baseUnits(config.payout.multiplierScale, "payout.multiplierScale");

  const canonicalJson = canonicalize(config);
  const configHash = keccak256(toUtf8Bytes(canonicalJson));
  const releaseBlockers = collectPlaceholders(config);
  if (config.randomness.protocolId === "UNSELECTED" &&
      !releaseBlockers.includes("config.randomness.protocolId=UNSELECTED")) {
    releaseBlockers.push("config.randomness.protocolId=UNSELECTED");
  }
  return Object.freeze({
    canonicalJson,
    configHash,
    releaseReady: releaseBlockers.length === 0,
    releaseBlockers: Object.freeze(releaseBlockers)
  });
}

module.exports = { canonicalize, validateGameConfig };
