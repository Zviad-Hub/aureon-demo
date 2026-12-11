import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  evaluateServerGrid,
  maxPayoutForStake,
  MAX_PAYOUT_MULTIPLIER,
} from "./game_math.ts";

Deno.test("maximum payout multiplier is 31.2x", () => {
  assertEquals(MAX_PAYOUT_MULTIPLIER, 31.2);
  assertEquals(maxPayoutForStake(1000), 31200);
});

Deno.test("five Jokers on every selected row produce the maximum payout", () => {
  const allJokers = Array.from({ length: 3 }, () => Array(5).fill("joker"));
  const result = evaluateServerGrid(allJokers, 1000, [0, 1, 2]);
  assertEquals(result.winAmount, 31200);
  assertEquals(result.winningRows, [0, 1, 2]);
  assertEquals(result.jokerHit, true);
});

Deno.test("splitting the same stake across one, two, or three lines preserves the maximum total", () => {
  const allJokers = Array.from({ length: 3 }, () => Array(5).fill("joker"));
  assertEquals(evaluateServerGrid(allJokers, 1000, [0]).winAmount, 31200);
  assertEquals(evaluateServerGrid(allJokers, 1000, [0, 1]).winAmount, 31200);
  assertEquals(evaluateServerGrid(allJokers, 1000, [0, 1, 2]).winAmount, 31200);
});

Deno.test("non-winning grid pays zero", () => {
  const grid = [
    ["diamond", "orb", "moon", "key", "coin"],
    ["star", "diamond", "orb", "moon", "key"],
    ["coin", "star", "diamond", "orb", "moon"],
  ];
  assertEquals(evaluateServerGrid(grid, 1000, [0, 1, 2]).winAmount, 0);
});

Deno.test("a winning run must start at the left edge and contain at least three symbols", () => {
  const grid = [
    ["coin", "diamond", "diamond", "diamond", "star"],
    ["star", "orb", "moon", "key", "coin"],
    ["star", "orb", "moon", "key", "coin"],
  ];
  assertEquals(evaluateServerGrid(grid, 100, [0]).winAmount, 520);
});

Deno.test("rejects malformed grids, duplicate lines, and invalid stakes", () => {
  assertThrows(() => evaluateServerGrid([["joker"]], 10, [0]));
  assertThrows(() => evaluateServerGrid(Array.from({ length: 3 }, () => Array(5).fill("joker")), 10, [0, 0]));
  assertThrows(() => evaluateServerGrid(Array.from({ length: 3 }, () => Array(5).fill("joker")), 0, [0]));
  assertThrows(() => maxPayoutForStake(1.5));
});
