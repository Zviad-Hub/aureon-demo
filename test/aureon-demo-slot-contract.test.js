"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const edge = fs.readFileSync(path.join(root, "supabase/functions/hyper-function/index.ts"), "utf8");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261209_aureon_stakes_up_to_1000.sql"), "utf8");
const mathAudit = fs.readFileSync(path.join(root, "scripts/analyze_aureon_demo_game_math.py"), "utf8");

function parseObjectEntries(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, label + " declaration must exist");
  const entries = [...match[1].matchAll(/([A-Za-z][A-Za-z0-9_]*):\s*([0-9]+(?:\.[0-9]+)?)/g)];
  assert.ok(entries.length > 0, label + " must contain numeric entries");
  return Object.fromEntries(entries.map(([, key, value]) => [key, Number(value)]));
}

function parseQuotedArray(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, label + " declaration must exist");
  return [...match[1].matchAll(/["']([^"']+)["']/g)].map(([, value]) => value);
}

function parseStakeList(source, pattern, label) {
  const match = source.match(pattern);
  assert.ok(match, label + " stake allowlist must exist");
  return match[1].split(",").map(value => Number(value.trim()));
}

describe("AUREON demo slot source contract", () => {
  it("keeps the browser display paytable identical to the authoritative Edge Function", () => {
    const client = parseObjectEntries(html, /const payouts=\{([^}]+)\};/, "client payouts");
    const server = parseObjectEntries(edge, /const GAME_PAYOUTS: Record<string, number> = \{([^}]+)\};/, "server payouts");
    const units = parseObjectEntries(edge, /const GAME_PAYOUT_UNITS: Record<string, number> = \{([^}]+)\};/, "integer payout units");
    assert.deepEqual(client, server);
    for (const [symbol, multiplier] of Object.entries(server)) assert.equal(units[symbol], multiplier * 100);
  });

  it("keeps the browser symbol registry identical to the Edge Function registry", () => {
    const client = parseQuotedArray(html, /const symbols=\[([^\]]+)\];/, "client symbols");
    const server = parseQuotedArray(edge, /const GAME_SYMBOLS = \[([^\]]+)\] as const;/, "server symbols");
    assert.deepEqual(client, server);
  });

  it("keeps Edge Function and SQL stake allowlists identical", () => {
    const edgeStakes = parseStakeList(edge, /!\[([0-9, ]+)\]\.includes\(stake\)/, "Edge Function");
    const migrationStakes = parseStakeList(migration, /check \(stake in \(([0-9, ]+)\)\)/, "SQL migration");
    assert.deepEqual(edgeStakes, migrationStakes);
    assert.deepEqual(edgeStakes, [5, 10, 20, 25, 50, 100, 250, 500, 1000]);
  });

  it("keeps the database hard cap above the current maximum evaluator multiplier", () => {
    const payouts = parseObjectEntries(edge, /const GAME_PAYOUTS: Record<string, number> = \{([^}]+)\};/, "server payouts");
    const maxBase = Math.max(...Object.values(payouts));
    const maxFiveSymbolJokerRun = maxBase * (5 - 2) * 2;
    const capMatch = migration.match(/p_win_amount > p_stake \* ([0-9]+)/);
    assert.ok(capMatch, "SQL maximum win guard must exist");
    const databaseCap = Number(capMatch[1]);
    assert.ok(Math.abs(maxFiveSymbolJokerRun - 31.2) < 1e-12);
    assert.ok(databaseCap >= maxFiveSymbolJokerRun);
  });

  it("keeps the exact RTP audit probability model aligned with server randomness", () => {
    assert.match(edge, /secureRandomIndex\(10_000\) < 550/);
    assert.match(edge, /GAME_SYMBOLS\[secureRandomIndex\(6\)\]/);
    assert.match(mathAudit, /uniform_index_probabilities\(10_000\)/);
    assert.match(mathAudit, /uniform_index_probabilities\(6\)/);
    assert.match(mathAudit, /Fraction\(11, 200\)/);
    assert.match(mathAudit, /Fraction\(2583665170437, 3200000000000\)/);
    assert.doesNotMatch(mathAudit, /modulo_index_probabilities/);
  });

  it("keeps server-side outcome generation and integer final rounding explicit", () => {
    const gridStart = edge.indexOf("function createServerGrid()");
    const gridEnd = edge.indexOf("function evaluateServerGrid", gridStart);
    assert.ok(gridStart >= 0 && gridEnd > gridStart);
    const generator = edge.slice(gridStart, gridEnd);
    assert.match(generator, /secureRandomIndex\(10_000\)/);
    const randomStart = edge.indexOf("function secureRandomIndex(");
    const randomEnd = edge.indexOf("function createServerGrid()", randomStart);
    assert.ok(randomStart >= 0 && randomEnd > randomStart);
    const randomHelper = edge.slice(randomStart, randomEnd);
    assert.match(randomHelper, /acceptanceLimit/);
    assert.match(randomHelper, /values\[0\] >= acceptanceLimit/);
    assert.match(randomHelper, /values\[0\] % max/);
    const evaluatorStart = gridEnd;
    const evaluatorEnd = edge.indexOf("function json(", evaluatorStart);
    const evaluator = edge.slice(evaluatorStart, evaluatorEnd);
    assert.match(evaluator, /const winAmount = Math\.floor\(\(stake \* winUnits\) \/ \(selectedLines\.length \* GAME_PAYOUT_SCALE\)\)/);
    assert.doesNotMatch(evaluator, /lineStake = stake \/ selectedLines\.length/);
    assert.equal(Math.floor((250 * (1560 + 2080 + 1040)) / (3 * 100)), 3900);
    assert.equal(Math.floor((500 * (1560 + 2080 + 1040)) / (3 * 100)), 7800);
    assert.equal(Math.floor((1000 * (1560 + 2080 + 1040)) / (3 * 100)), 15600);
  });
});
