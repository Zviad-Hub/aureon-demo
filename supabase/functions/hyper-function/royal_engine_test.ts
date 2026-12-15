import { evaluateRoyalGrid, ROYAL_BETS, createRoyalGrid } from "./royal_engine.ts";
Deno.test("Royal server grid is 5 reels by 3 rows with valid symbols", () => {
  const grid=createRoyalGrid();
  if(grid.length!==5 || grid.some(c=>c.length!==3 || c.some(s=>s<0||s>7))) throw new Error("invalid generated grid");
});
Deno.test("Royal all-seven board pays all ten original paylines", () => {
  const g=Array.from({length:5},()=>[6,6,6]);
  const r=evaluateRoyalGrid(g,10);
  if(r.winAmount!==57500 || r.scatterCount!==0) throw new Error("unexpected all-seven payout");
});
Deno.test("Royal scatter grants ten free spins and original multiplier", () => {
  const g=Array.from({length:5},()=>[7,7,7]);
  const r=evaluateRoyalGrid(g,10);
  if(r.winAmount!==500 || r.freeSpinsAwarded!==10) throw new Error("unexpected scatter payout");
});
Deno.test("Royal floors aggregate fractional payout once to whole AUC", () => {
  const g=[[2,6,1],[5,6,1],[0,6,5],[4,6,4],[2,0,6]];
  const r=evaluateRoyalGrid(g,5);
  if(r.rawWinAmount!==287.5 || r.winAmount!==287) throw new Error("unexpected whole-AUC rounding");
});
Deno.test("Royal maximum exposure is conservatively bounded", () => {
  for(const stake of ROYAL_BETS) {
    const r=evaluateRoyalGrid(Array.from({length:5},()=>[0,1,2]),stake);
    if(r.maxExposure!==stake*5800) throw new Error("incorrect exposure bound");
  }
});
Deno.test("Royal rejects invalid grids and stakes", () => {
  let gridRejected=false,stakeRejected=false;
  try { evaluateRoyalGrid([[9,9,9]],5); } catch { gridRejected=true; }
  try { evaluateRoyalGrid(Array.from({length:5},()=>[0,1,2]),7); } catch { stakeRejected=true; }
  if(!gridRejected || !stakeRejected) throw new Error("invalid input accepted");
});
Deno.test("Royal bet options match AUREON", () => {
  if(ROYAL_BETS.join(",")!=="5,10,20,25,50,100,250,500,1000") throw new Error("bet schedule changed");
});
