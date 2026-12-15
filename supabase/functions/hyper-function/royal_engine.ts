// AUREON ROYAL server-side game engine.
// This module is intentionally pure: no balances, database access, or client-controlled outcomes.
export const ROYAL_BETS = [5, 10, 20, 25, 50, 100, 250, 500, 1000] as const;
export const ROYAL_SYMBOLS = ["cherry", "lemon", "orange", "grapes", "watermelon", "bell", "seven", "star"] as const;
export const ROYAL_LINES = [
  [1,1,1,1,1], [0,0,0,0,0], [2,2,2,2,2],
  [0,1,2,1,0], [2,1,0,1,2], [0,0,1,2,2],
  [2,2,1,0,0], [1,0,0,0,1], [1,2,2,2,1], [1,0,1,2,1],
] as const;
const WEIGHTS = [20,20,16,16,12,8,5,4] as const;
const PAYOUTS = [
  [12,35,140], [12,35,140], [18,60,230], [18,60,230],
  [30,115,460], [58,230,1150], [115,575,5750], [0,0,0],
] as const;
const TOTAL_WEIGHT = WEIGHTS.reduce((a,b)=>a+b,0);

function randomInt(max: number): number {
  if (!Number.isSafeInteger(max) || max < 1 || max > 65536) throw new Error("invalid random range");
  const limit = Math.floor(65536 / max) * max;
  const sample = new Uint16Array(1);
  do { crypto.getRandomValues(sample); } while (sample[0] >= limit);
  return sample[0] % max;
}
function pickSymbol(): number {
  let n = randomInt(TOTAL_WEIGHT);
  for (let i=0;i<WEIGHTS.length;i++) { if (n < WEIGHTS[i]) return i; n -= WEIGHTS[i]; }
  throw new Error("symbol selection failed");
}
export function createRoyalGrid(): number[][] {
  return Array.from({length:5},()=>Array.from({length:3},()=>pickSymbol()));
}
export function evaluateRoyalGrid(grid: unknown, stake: number) {
  if (!Number.isSafeInteger(stake) || !(ROYAL_BETS as readonly number[]).includes(stake)) throw new Error("invalid stake");
  if (!Array.isArray(grid) || grid.length !== 5 || grid.some(col => !Array.isArray(col) || col.length !== 3 || col.some(v => !Number.isInteger(v) || v < 0 || v >= ROYAL_SYMBOLS.length))) {
    throw new Error("invalid Royal grid");
  }
  const wins: Array<{line:number;symbol:number;count:number;amount:number;cells:number[][]}> = [];
  let total = 0;
  for (let line=0;line<ROYAL_LINES.length;line++) {
    const path=ROYAL_LINES[line], symbol=grid[0][path[0]];
    if (symbol===7) continue;
    let count=1;
    while(count<5 && grid[count][path[count]]===symbol) count++;
    if(count>=3) {
      const amount=PAYOUTS[symbol][count-3]*(stake/10);
      total+=amount;
      wins.push({line,symbol,count,amount,cells:Array.from({length:count},(_,reel)=>[reel,path[reel]])});
    }
  }
  const scatterCells:number[][]=[];
  for(let reel=0;reel<5;reel++) for(let row=0;row<3;row++) if(grid[reel][row]===7) scatterCells.push([reel,row]);
  const scatterCount=scatterCells.length;
  if(scatterCount>=3) {
    const amount=stake*({3:2,4:10,5:50} as Record<number,number>)[Math.min(5,scatterCount)];
    total+=amount;
    wins.push({line:-1,symbol:7,count:scatterCount,amount,cells:scatterCells});
  }
  // Match AUREON's existing whole-AUC accounting: floor the aggregate once.
  const winAmount=Math.floor(total+1e-9);
  // Conservative upper bound: maximum line exposure plus maximum scatter award.
  const maxExposure=stake*5800;
  return {
    grid, wins, scatterCount, freeSpinsAwarded:scatterCount>=3?10:0,
    rawWinAmount:total, winAmount, maxExposure,
  };
}
