// Pure server-side AUREON slot payout rules. Keep behavior aligned with the
// published game paytable; this module contains no network or database access.
export const GAME_PAYOUTS: Readonly<Record<string, number>> = Object.freeze({
  diamond: 5.2,
  orb: 3.9,
  moon: 3.25,
  key: 2.6,
  coin: 1.95,
  star: 1.3,
});

export const MAX_PAYOUT_MULTIPLIER = 31.2;
// The database currently allows a 32x settlement ceiling as rounding headroom.
export const MAX_SETTLEMENT_MULTIPLIER = 32;

export function maxPayoutForStake(stake: number): number {
  if (!Number.isSafeInteger(stake) || stake <= 0) {
    throw new Error("Stake must be a positive safe integer.");
  }
  return Math.floor(stake * MAX_PAYOUT_MULTIPLIER);
}

export function evaluateServerGrid(grid: string[][], stake: number, selectedLines: number[]) {
  if (!Number.isSafeInteger(stake) || stake <= 0) {
    throw new Error("Stake must be a positive safe integer.");
  }
  if (!Array.isArray(grid) || grid.length !== 3 ||
      grid.some((row) => !Array.isArray(row) || row.length !== 5)) {
    throw new Error("Grid must be exactly 3 rows by 5 columns.");
  }
  if (!Array.isArray(selectedLines) || selectedLines.length < 1 ||
      selectedLines.length > 3 ||
      selectedLines.some((row) => !Number.isInteger(row) || row < 0 || row > 2) ||
      new Set(selectedLines).size !== selectedLines.length) {
    throw new Error("Selected lines must be 1 to 3 unique row indexes.");
  }
  if (grid.some((row) => row.some((symbol) =>
    typeof symbol !== "string" ||
    (symbol !== "joker" && !Object.hasOwn(GAME_PAYOUTS, symbol))
  ))) {
    throw new Error("Grid contains an unknown symbol.");
  }

  const lineStake = stake / selectedLines.length;
  let win = 0;
  const marked: string[] = [];
  const winningRows: number[] = [];
  let jokerHit = false;

  for (const row of selectedLines) {
    let best: { begin: number; end: number; value: number; hasJoker: boolean } | null = null;
    for (const target of Object.keys(GAME_PAYOUTS)) {
      let c = 0;
      while (c < 5) {
        if (grid[row][c] !== target && grid[row][c] !== "joker") { c++; continue; }
        const begin = c;
        while (c < 5 && (grid[row][c] === target || grid[row][c] === "joker")) c++;
        const run = c - begin;
        if (run >= 3) {
          const hasJoker = grid[row].slice(begin, c).includes("joker");
          const value = GAME_PAYOUTS[target] * (run - 2) * (hasJoker ? 2 : 1);
          if (!best || value > best.value) best = { begin, end: c, value, hasJoker };
        }
      }
    }
    if (best) {
      win += lineStake * best.value;
      winningRows.push(row);
      if (best.hasJoker) jokerHit = true;
      for (let k = best.begin; k < best.end; k++) marked.push(row + ":" + k);
    }
  }
  const winAmount = Math.floor(win);
  if (winAmount > maxPayoutForStake(stake)) {
    throw new Error("Calculated payout exceeded the tested maximum payout.");
  }
  return { winAmount, marked, winningRows, jokerHit };
}
