"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261214_aureon_treasure_reward_cap.sql"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const edge = fs.readFileSync(path.join(root, "supabase/functions/hyper-function/index.ts"), "utf8");

describe("AUREON demo treasure reward safety", () => {
  it("caps every stored treasure reward at 2,000 demo credits", () => {
    assert.match(migration, /check \(reward_amount between 1 and 2000\)/i);
    assert.match(migration, /v_reward > 2000/i);
  });

  it("accepts only the published demo stake tiers as the reward source", () => {
    assert.match(migration, /v_stake not in \(5, 10, 20, 25, 50, 100, 250, 500, 1000\)/i);
    assert.match(migration, /v_stake > 1000/i);
  });

  it("keeps treasure claiming server-authoritative and retry-safe", () => {
    assert.match(migration, /for update/i);
    assert.match(migration, /where claim_id = p_claim_id/i);
    assert.match(migration, /v_existing\.user_id <> p_user_id/i);
    assert.match(migration, /source_round_id\)/i);
    assert.match(migration, /'treasure_win'/i);
    assert.match(migration, /withdrawable_balance = withdrawable_balance \+ v_reward/i);
    assert.match(migration, /balance = balance \+ v_reward/i);
  });

  it("does not display a chest reward amount before the server confirms the claim", () => {
    const openPortal = html.slice(html.indexOf("async function openTreasurePortal()"), html.indexOf("async function spin()", html.indexOf("async function openTreasurePortal()")));
    assert.ok(openPortal.length > 0);
    assert.match(openPortal, /Choose one mysterious chest\. Your reward will be revealed after opening/);
    assert.match(openPortal, /აირჩიე ერთი იდუმალი სკივრი — ჯილდოს ოდენობას გახსნის შემდეგ გაიგებ/);
    assert.doesNotMatch(openPortal, /prizes\[\d\]|format\(chestPrizes/);
    assert.match(edge, /action === "claim_treasure"/);
  });
});
