import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { ethers } from "npm:ethers@6";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("AUREON_SERVICE_ROLE_KEY")!;
const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const CHAIN_ID = "0xaa36a7";
const REQUIRED_CONFIRMATIONS = 12;
const DOMAIN = "zviad-hub.github.io";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://zviad-hub.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json",
};

const userClient = (authorization: string) =>
  createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function rpc(method: string, params: unknown[]) {
  const response = await fetch(SEPOLIA_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw new Error("Sepolia RPC მიუწვდომელია.");
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || "Sepolia RPC შეცდომა.");
  return payload.result;
}


const ROYAL_SYMBOLS = [
  { k: "🍒", w: 20, p: [12, 35, 140] },
  { k: "🍋", w: 20, p: [12, 35, 140] },
  { k: "🍊", w: 16, p: [18, 60, 230] },
  { k: "🍇", w: 16, p: [18, 60, 230] },
  { k: "🍉", w: 12, p: [30, 115, 460] },
  { k: "🔔", w: 8, p: [58, 230, 1150] },
  { k: "7", w: 5, p: [115, 575, 5750] },
  { k: "⭐", w: 4, p: [] },
] as const;
const ROYAL_LINES = [
  [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],
  [0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[1,0,1,2,1],
];
function royalRandomIndex(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % max;
}
function royalPick(): number {
  const total = ROYAL_SYMBOLS.reduce((n, s) => n + s.w, 0);
  let n = royalRandomIndex(total);
  for (let i = 0; i < ROYAL_SYMBOLS.length; i++) {
    if (n < ROYAL_SYMBOLS[i].w) return i;
    n -= ROYAL_SYMBOLS[i].w;
  }
  return 0;
}
function royalGrid(): number[][] {
  return Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => royalPick()));
}
function evaluateRoyalGrid(grid: number[][], stake: number) {
  const wins: Array<Record<string, unknown>> = [];
  const marked: string[] = [];
  let total = 0;
  for (let li = 0; li < ROYAL_LINES.length; li++) {
    const line = ROYAL_LINES[li];
    const sym = grid[0][line[0]];
    if (sym === 7) continue;
    let count = 1;
    while (count < 5 && grid[count][line[count]] === sym) count++;
    if (count >= 3) {
      const amount = ROYAL_SYMBOLS[sym].p[count - 3] * (stake / 10);
      const cells = Array.from({ length: count }, (_, reel) => [reel, line[reel]]);
      total += amount;
      cells.forEach(([reel, row]) => marked.push(reel + ":" + row));
      wins.push({ li, sym, c: count, amt: amount, cells });
    }
  }
  const stars: number[][] = [];
  grid.forEach((column, reel) => column.forEach((symbol, row) => {
    if (symbol === 7) stars.push([reel, row]);
  }));
  if (stars.length >= 3) {
    const amount = stake * ({ 3: 2, 4: 10, 5: 50 }[Math.min(5, stars.length)]!);
    total += amount;
    wins.push({ sc: true, n: stars.length, amt: amount, cells: stars });
    stars.forEach(([reel, row]) => marked.push(reel + ":" + row));
  }
  return { wins, marked, sc: stars.length, winAmount: Math.floor(total) };
}

const GAME_SYMBOLS = ["diamond", "orb", "moon", "key", "coin", "star", "joker"] as const;
const GAME_PAYOUTS: Record<string, number> = {
  diamond: 5.2, orb: 3.9, moon: 3.25, key: 2.6, coin: 1.95, star: 1.3,
};

function secureRandomIndex(max: number): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0] % max;
}

function createServerGrid(): string[][] {
  // Match the current game design: 5.5% Joker, with the other six symbols
  // sharing the remaining probability equally. Keep randomness server-side.
  return Array.from({ length: 3 }, () =>
    Array.from({ length: 5 }, () =>
      secureRandomIndex(10_000) < 550
        ? "joker"
        : GAME_SYMBOLS[secureRandomIndex(6)]
    )
  );
}

function evaluateServerGrid(grid: string[][], stake: number, selectedLines: number[]) {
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
  return { winAmount: Math.floor(win), marked, winningRows, jokerHit };
}


const PHARAOH_SYMBOLS = [
  { id: "scarab", weight: 13, pay3: 2, pay4: 5, pay5: 15 },
  { id: "ankh", weight: 12, pay3: 2, pay4: 6, pay5: 18 },
  { id: "eye", weight: 11, pay3: 3, pay4: 7, pay5: 20 },
  { id: "sphinx", weight: 9, pay3: 5, pay4: 12, pay5: 30 },
  { id: "pyramid", weight: 7, pay3: 8, pay4: 20, pay5: 50 },
  { id: "horus", weight: 5, pay3: 10, pay4: 25, pay5: 60 },
  { id: "pharaoh", weight: 2, pay3: 25, pay4: 80, pay5: 250 },
] as const;

const PHARAOH_FIXED_LINES = [
  [0,3,6,9,12],[1,4,7,10,13],[2,5,8,11,14],
  [0,4,8,10,12],[2,4,6,10,14],
  [0,4,6,10,12],[2,4,8,10,14],
  [1,3,7,9,13],[1,5,7,11,13],
  [0,3,7,9,12],[2,5,7,11,14],
  [0,4,8,11,14],[2,4,6,9,12],
  [1,4,8,10,13],[1,4,6,10,13],
];

function pharaohRandomIndex(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= limit);
  return value[0] % max;
}

function pharaohRandomSymbol(): string {
  const total = PHARAOH_SYMBOLS.reduce((sum, symbol) => sum + symbol.weight, 0);
  let value = pharaohRandomIndex(total);
  for (const symbol of PHARAOH_SYMBOLS) {
    if (value < symbol.weight) return symbol.id;
    value -= symbol.weight;
  }
  return "scarab";
}

function pharaohGrid(): string[] {
  return Array.from({ length: 15 }, () => pharaohRandomSymbol());
}

function pharaohValidatePaylines(value: unknown): number[][] | null {
  if (!Array.isArray(value) || value.length !== 25) return null;
  const lines: number[][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < value.length; i++) {
    const candidate = value[i];
    if (!Array.isArray(candidate) || candidate.length !== 5 ||
        candidate.some((cell: unknown, reel: number) =>
          !Number.isInteger(cell) || (cell as number) < 0 || (cell as number) > 14 ||
          Math.floor((cell as number) / 3) !== reel
        )) return null;
    const line = candidate as number[];
    const key = line.join(",");
    if (seen.has(key)) return null;
    seen.add(key);
    if (i < PHARAOH_FIXED_LINES.length &&
        key !== PHARAOH_FIXED_LINES[i].join(",")) return null;
    lines.push(line);
  }
  return lines;
}

function evaluatePharaohGrid(grid: string[], stake: number, paylines: number[][]) {
  let totalWin = 0;
  const winningLines: Array<Record<string, unknown>> = [];
  for (let i = 0; i < paylines.length; i++) {
    const line = paylines[i];
    const first = PHARAOH_SYMBOLS.find((symbol) => symbol.id === grid[line[0]]);
    if (!first) continue;
    let count = 1;
    while (count < 5 && grid[line[count]] === first.id) count++;
    if (count >= 3) {
      const multiplier = count === 3 ? first.pay3 : count === 4 ? first.pay4 : first.pay5;
      const lineWin = (stake / 25) * multiplier;
      totalWin += lineWin;
      winningLines.push({
        line: i,
        count,
        symbol: first.id,
        win: lineWin,
        cells: line.slice(0, count),
      });
    }
  }
  return {
    totalWin: Math.floor(totalWin + 1e-9),
    winningLines,
  };
}

function createPharaohJackpot(level: string) {
  const emblems = ["sand", "silver", "gold", "pharaoh"];
  const deck = Array.from({ length: 12 }, () => emblems[pharaohRandomIndex(emblems.length)]);
  const guaranteed = emblems[pharaohRandomIndex(emblems.length)];
  const positions = new Set<number>();
  while (positions.size < 3) positions.add(pharaohRandomIndex(12));
  for (const index of positions) deck[index] = guaranteed;
  return { level, deck };
}

function rollPharaohJackpot(stake: number) {
  const levels = [
    { id: "sand", weight: 0.40, minBet: 1 },
    { id: "silver", weight: 0.30, minBet: 5 },
    { id: "gold", weight: 0.20, minBet: 10 },
    { id: "pharaoh", weight: 0.10, minBet: 20 },
  ].filter((level) => stake >= level.minBet);
  if (!levels.length || pharaohRandomIndex(1_000_000) >= 8_000) return null;
  const total = levels.reduce((sum, level) => sum + level.weight, 0);
  let pick = (pharaohRandomIndex(1_000_000) / 1_000_000) * total;
  for (const level of levels) {
    pick -= level.weight;
    if (pick <= 0) return createPharaohJackpot(level.id);
  }
  return createPharaohJackpot(levels[levels.length - 1].id);
}

function createPharaohPyramid() {
  const prizes = [10, 25, 50, 100, 250, 500, 1000];
  for (let i = prizes.length - 1; i > 0; i--) {
    const j = pharaohRandomIndex(i + 1);
    [prizes[i], prizes[j]] = [prizes[j], prizes[i]];
  }
  return { prizes: prizes.slice(0, 3), treasureIndex: pharaohRandomIndex(3) };
}

async function readPharaohJackpotPools() {
  const { data, error } = await admin.from("aureon_pharaoh_jackpot_pools")
    .select("level_id,amount");
  if (error) throw error;
  const pools: Record<string, number> = {};
  for (const row of data || []) pools[row.level_id] = Number(row.amount || 0);
  return pools;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}


type BJCard = { r: string; v: number; s: string };
function bjShuffle<T>(a:T[]):T[] {
  for(let i=a.length-1;i>0;i--){const x=new Uint32Array(1);crypto.getRandomValues(x);const j=x[0]%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function bjDeck():BJCard[] {
  const suits=["♠","♥","♦","♣"], ranks=[["2",2],["3",3],["4",4],["5",5],["6",6],["7",7],["8",8],["9",9],["10",10],["J",10],["Q",10],["K",10],["A",11]] as const;
  const d:BJCard[]=[];for(let n=0;n<4;n++)for(const suit of suits)for(const [r,v] of ranks)d.push({r,v,s:suit});
  return bjShuffle(d);
}
function bjTotal(hand:BJCard[]):number {
  let total=hand.reduce((n,c)=>n+c.v,0),aces=hand.filter(c=>c.r==="A").length;
  while(total>21&&aces>0){total-=10;aces--;}return total;
}
function bjNatural(hand:BJCard[]):boolean{return hand.length===2&&bjTotal(hand)===21;}
function bjPublic(st:any,finished=false){
  return {player:st.player,dealer:finished?st.dealer:[st.dealer[0],null],playerTotal:bjTotal(st.player),dealerTotal:finished?bjTotal(st.dealer):null,finished:finished===true,outcome:st.outcome||null};
}

async function bjSaveActive(userId:string,roundId:string,oldState:any,newState:any,stakeDelta:number,stake:number){
 const {data,error}=await admin.rpc("aureon_blackjack_commit",{
  p_user_id:userId,p_round_id:roundId,p_expected_state:oldState,p_new_state:newState,
  p_stake_delta:stakeDelta,p_payout:0,p_status:"active",p_event:"loss"
 });
 if(error||!data)throw new Error(error?.message||"Blackjack round update failed");
 return {ok:true,roundId,state:bjPublic(data.state,false),stake:Number(data.stake||stake),balance:Number(data.balance||0),status:"active"};
}

async function bjFinish(userId:string,roundId:string,oldState:any,newState:any,stakeDelta:number,payout:number,outcome:string){
  newState.outcome=outcome;
  const {data,error}=await admin.rpc("aureon_blackjack_commit",{
    p_user_id:userId,p_round_id:roundId,p_expected_state:oldState,p_new_state:newState,
    p_stake_delta:stakeDelta,p_payout:payout,p_status:"finished",p_event:outcome==="push"?"push":outcome==="loss"?"loss":"payout"
  });
  if(error||!data)throw new Error(error?.message||"Blackjack settlement failed");
  return {ok:true,roundId,state:bjPublic(data.state,true),stake:Number(data.stake||0),payout:Number(data.payout||0),balance:Number(data.balance||0),status:"finished",replayed:data.replayed===true};
}
async function bjDealerPlay(st:any){
  while(bjTotal(st.dealer)<17&&st.deck.length)st.dealer.push(st.deck.pop());
  const p=bjTotal(st.player),d=bjTotal(st.dealer);
  if(p>21)return "loss";
  if(d>21||p>d)return "win";
  if(p<d)return "loss";
  return "push";
}


type NardiState = { pts:number[]; bar:Record<string,number>; off:Record<string,number>; turn:number; dice:number[]; turnRoll?:number[]; lastAiDice?:number[]; over:boolean; winner:number|null; baseStake:number; cubeMultiplier:number; cubeOwner:number; pendingBy:number|null; pendingMultiplier:number|null };
const nardiDie=()=>{const a=new Uint32Array(1);do{crypto.getRandomValues(a);}while(a[0]>=4294967292);return (a[0]%6)+1;};
function nardiStartState():NardiState {
 const pts=Array(24).fill(0);pts[23]=2;pts[12]=5;pts[7]=3;pts[5]=5;pts[0]=-2;pts[11]=-5;pts[16]=-3;pts[18]=-5;
 return {pts,bar:{"1":0,"-1":0},off:{"1":0,"-1":0},turn:1,dice:[],over:false,winner:null,baseStake:0,cubeMultiplier:1,cubeOwner:0,pendingBy:null,pendingMultiplier:null};
}
function nardiHome(s:NardiState,p:number):boolean {
 if(s.bar[String(p)]>0)return false;
 for(let d=1;d<=24;d++){const n=s.pts[(d-1)]*p;if((p===1&&d>6&&n>0)||(p===-1&&d<19&&n>0))return false;}
 return true;
}
function nardiFarthest(s:NardiState,p:number):number {
 let f=0;for(let d=1;d<=24;d++)if(s.pts[(d-1)]*p>0)f=p===1?Math.max(f,d):Math.max(f,25-d);return f;
}
function nardiDest(s:NardiState,p:number,from:number,die:number):number[] {
 const to=from===25?(p===1?25-die:die):(p===1?from-die:from+die);
 if(to>=1&&to<=24){const v=s.pts[(to-1)];return v*p>=-1?[to]:[];}
 if(!nardiHome(s,p))return [];
 const inHome=p===1?from>=1&&from<=6:from>=19&&from<=24;
 if(!inHome)return [];
 const exact=p===1?from===die:25-from===die, over=p===1?from<die:25-from<die;
 return exact||(over&&from===nardiFarthest(s,p))?[0]:[];
}
function nardiMoves(s:NardiState,p:number):{from:number;to:number;die:number}[] {
 const sources=s.bar[String(p)]>0?[25]:Array.from({length:24},(_,i)=>i+1).filter(d=>s.pts[(d-1)]*p>0);
 const out:{from:number;to:number;die:number}[]=[];
 for(const from of sources)for(const die of [...new Set(s.dice)])for(const to of nardiDest(s,p,from,die))out.push({from,to,die});
 return out;
}
function nardiClone(s:NardiState):NardiState {
 return {...s,pts:[...s.pts],bar:{...s.bar},off:{...s.off},dice:[...s.dice]};
}
function nardiStateKey(s:NardiState,p:number):string {
 return p+"|"+s.pts.join(",")+"|"+s.bar["1"]+","+s.bar["-1"]+"|"+s.off["1"]+","+s.off["-1"]+"|"+[...s.dice].sort((a,b)=>a-b).join(",");
}
function nardiMaxPlays(s:NardiState,p:number,memo=new Map<string,number>()):number {
 if(!s.dice.length||s.over)return 0;
 const key=nardiStateKey(s,p);const cached=memo.get(key);if(cached!==undefined)return cached;
 let best=0;
 for(const move of nardiMoves(s,p)){
  const next=nardiClone(s);nardiApply(next,p,move);
  best=Math.max(best,1+nardiMaxPlays(next,p,memo));
  if(best===s.dice.length)break;
 }
 memo.set(key,best);return best;
}
function nardiLegalMovePlan(s:NardiState,p:number):{moves:{from:number;to:number;die:number}[];maxPlays:number} {
 const moves=nardiMoves(s,p);if(!moves.length)return {moves:[],maxPlays:0};
 const memo=new Map<string,number>();const max=nardiMaxPlays(s,p,memo);
 let allowed=moves.filter(move=>{
  const next=nardiClone(s);nardiApply(next,p,move);
  return 1+nardiMaxPlays(next,p,memo)===max;
 });
 if(max===1&&new Set(s.dice).size>1){
  const highest=Math.max(...moves.map(move=>move.die));allowed=allowed.filter(move=>move.die===highest);
 }
 return {moves:allowed,maxPlays:max};
}
function nardiLegalMoves(s:NardiState,p:number):{from:number;to:number;die:number}[] {
 return nardiLegalMovePlan(s,p).moves;
}
function nardiApply(s:NardiState,p:number,m:{from:number;to:number;die:number}):void {
 if(m.from===25)s.bar[String(p)]--;else s.pts[(m.from-1)]-=p;
 if(m.to===0)s.off[String(p)]++;else{const i=(m.to-1);if(s.pts[i]*p===-1){s.pts[i]=0;s.bar[String(-p)]++;}s.pts[i]+=p;}
 const ix=s.dice.indexOf(m.die);if(ix<0)throw new Error("კამათლის ეს მნიშვნელობა აღარ არის ხელმისაწვდომი.");s.dice.splice(ix,1);
 if(s.off[String(p)]===15){s.over=true;s.winner=p;}
}
function nardiPip(s:NardiState,p:number):number {
 let total=(s.bar[String(p)]||0)*25;
 for(let d=1;d<=24;d++){
  const n=s.pts[(d-1)]*p;
  if(n>0)total+=n*(p===1?d:25-d);
 }
 return total;
}
function nardiPublic(s:NardiState,sessionId:string,version:number){return {sessionId,version,state:s};}
async function nardiExpected(body:any,userId:string){
 const sessionId=body?.sessionId,version=Number(body?.expectedVersion),expectedState=body?.expectedState;
 if(typeof sessionId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId))return null;

 // Backward compatibility for already-open tabs running the previous frontend.
 // New clients send a snapshot and take the fast path below; legacy clients
 // fetch the authoritative session once, then still use the atomic checked commit.
 if(expectedState==null&&body?.expectedVersion==null){
  const {data:row,error}=await admin.from("aureon_nardi_sessions")
   .select("session_id,state,version,status")
   .eq("session_id",sessionId).eq("user_id",userId).maybeSingle();
  if(error||!row||row.status!=="active")return null;
  return {version:Number(row.version),expectedState:row.state,state:structuredClone(row.state) as NardiState};
 }

 if(!Number.isSafeInteger(version)||version<0||!expectedState||typeof expectedState!=="object"||Array.isArray(expectedState)||
    !Array.isArray(expectedState.pts)||expectedState.pts.length!==24||
    !expectedState.bar||typeof expectedState.bar!=="object"||
    !expectedState.off||typeof expectedState.off!=="object"||
    !Array.isArray(expectedState.dice)||!Number.isInteger(expectedState.turn)||
    typeof expectedState.over!=="boolean")
  return null;
 return {version,expectedState,state:structuredClone(expectedState) as NardiState};
}
async function nardiSave(sessionId:string,userId:string,version:number,expectedState:NardiState,state:NardiState,status:string,stakeDelta=0){
 const {data,error}=await admin.rpc("aureon_nardi_commit_session_checked",{
  p_session_id:sessionId,p_user_id:userId,p_expected_version:version,
  p_expected_state:expectedState,p_state:state,p_status:status,p_stake_delta:stakeDelta
 });
 if(error||!data)throw new Error(error?.message||"ნარდის სესიის/ბალანსის შენახვა ვერ მოხერხდა.");
 return data;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "მხოლოდ POST მოთხოვნაა დაშვებული." }, 405);

  try {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
      return json({ error: "Edge Function-ის სერვერული კონფიგურაცია არასრულია." }, 500);
    }
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "საჭიროა შესული მომხმარებლის ავტორიზაცია." }, 401);
    }
    const authClient = userClient(authorization);
    // The Edge gateway already validates this JWT. Verify its ES256 signature
    // locally against cached JWKS instead of making a second Auth network call.
    const { data: authData, error: authError } = await authClient.auth.getClaims(authorization.slice(7));
    const userId = authData?.claims?.sub;
    if (authError || typeof userId !== "string" || !userId) {
      return json({ error: "სესია არავალიდურია. თავიდან შედი ანგარიშში." }, 401);
    }
    const body = await req.json();
    const action = body?.action;
    let royalStatePrefetch: any = null;

    // Only check the role required by this action. Player requests no longer
    // perform an unrelated admin-table lookup; admin actions never need a player lookup.
    const needsAdminRole = action === "admin_check" ||
      (typeof action === "string" && action.startsWith("admin_"));
    if (needsAdminRole) {
      const { data: adminRow, error: adminLookupError } = await admin
        .from("aureon_admin_users").select("user_id").eq("user_id", userId).maybeSingle();
      if (adminLookupError) {
        console.error("admin role lookup:", adminLookupError);
        return json({ error: "ანგარიშის როლის შემოწმება ვერ მოხერხდა." }, 500);
      }
      const isAureonAdmin = !!adminRow;
      if (action === "admin_check") {
        return isAureonAdmin
          ? json({ ok: true, isAdmin: true })
          : json({ error: "ამ ანგარიშს ადმინისტრატორის უფლება არ აქვს." }, 403);
      }
      if (!isAureonAdmin) {
        return json({ error: "ადმინისტრატორის უფლება არ გაქვს." }, 403);
      }
    } else if (!(typeof action === "string" && action.startsWith("nardi_"))) {
      let playerResult: any;
      if (action === "play_royal777_round" && body?.useFreeSpin === true) {
        // A free spin needs the saved bet. Fetch it alongside the player check
        // instead of adding another serial database round-trip.
        const [profileResult, stateResult] = await Promise.all([
          admin.from("player_profiles").select("user_id").eq("user_id", userId).maybeSingle(),
          admin.from("aureon_royal_state").select("free_spins,last_bet").eq("user_id", userId).maybeSingle(),
        ]);
        playerResult = profileResult;
        royalStatePrefetch = stateResult;
      } else {
        // Paid Royal spins do not need a separate state read; settlement handles
        // balance and free-spin rules atomically in the database.
        playerResult = await admin.from("player_profiles")
          .select("user_id").eq("user_id", userId).maybeSingle();
      }
      const { data: playerRow, error: playerLookupError } = playerResult;
      if (playerLookupError) {
        console.error("player profile lookup:", playerLookupError);
        return json({ error: "მოთამაშის პროფილის შემოწმება ვერ მოხერხდა." }, 500);
      }
      if (!playerRow) {
        return json({ error: "მოთამაშის ანგარიში ვერ მოიძებნა." }, 403);
      }
    }


    if (action === "nardi_balance") {
      const {data:account,error}=await admin.from("demo_credit_accounts")
        .select("balance,free_spin_balance,withdrawable_balance").eq("user_id",userId).maybeSingle();
      if(error||!account)return json({error:"AUREON ბალანსი ვერ ჩაიტვირთა."},500);
      return json({ok:true,balance:Number(account.balance||0),freeSpinBalance:Number(account.free_spin_balance||0),withdrawableBalance:Number(account.withdrawable_balance||0)});
    }

    if (action === "nardi_start") {
      const stake=Number(body?.stake);
      if(!Number.isSafeInteger(stake)||stake<1||stake>100)return json({error:"ნარდის ფსონი უნდა იყოს 1-დან 100 AUC-მდე."},400);
      const sessionId=crypto.randomUUID(), state=nardiStartState();
      state.baseStake=stake;
      const {data,error}=await admin.rpc("aureon_nardi_create_session",{
        p_session_id:sessionId,p_user_id:userId,p_stake:stake,p_state:state
      });
      if(error||!data)throw new Error(error?.message||"ნარდის სესიის დაწყება ან ფსონის ჩამოჭრა ვერ მოხერხდა.");
      return json({ok:true,...data});
    }
    if (action === "nardi_roll") {
      const sessionId=body?.sessionId;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.over||st.turn!==1||st.dice.length)return json({error:"ახლა კამათლის გაგორება არ შეიძლება."},409);
      st.lastAiDice=[];
      const a=nardiDie(),b=nardiDie();st.dice=a===b?[a,a,a,a]:[a,b];st.turnRoll=[...st.dice];
      if(!nardiMoves(st,1).length){st.dice=[];st.turn=-1;}
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,st.over?(st.winner===1?"won":"lost"):"active");
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }
    if (action === "nardi_move") {
      const sessionId=body?.sessionId,from=Number(body?.from),to=Number(body?.to),die=Number(body?.die);
      if(typeof sessionId!=="string"||!Number.isInteger(from)||!Number.isInteger(to)||!Number.isInteger(die))return json({error:"სვლის მონაცემები არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.over||st.turn!==1)return json({error:"ახლა შენი სვლა არ არის."},409);
      const plan=nardiLegalMovePlan(st,1);
      const legal=plan.moves.find(m=>m.from===from&&m.to===to&&m.die===die);
      if(!legal)return json({error:"ეს სვლა წესებით დაშვებული არ არის."},400);
      nardiApply(st,1,legal);
      // The optimal move plan already proves whether another die must be played.
      // Avoid recalculating the full recursive move tree after every accepted move.
      if(!st.over&&plan.maxPlays<=1){st.dice=[];st.turnRoll=[];st.turn=-1;}
      const status=st.over?(st.winner===1?"won":"lost"):"active";
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,status);
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "nardi_pass") {
      const sessionId=body?.sessionId;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.over||st.turn!==1||nardiMoves(st,1).length)return json({error:"სვლა ჯერ კიდევ გაქვს შესაძლებელი."},409);
      st.dice=[];st.turn=-1;
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,"active");
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "nardi_offer_double") {
      const sessionId=body?.sessionId;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      const multiplier=Number(st.cubeMultiplier||1),owner=Number(st.cubeOwner||0);
      if(st.over||st.turn!==1||st.dice.length||st.pendingBy!==null||multiplier>=3||(owner!==0&&owner!==1))
        return json({error:"ახლა ფსონის გაზრდა არ შეიძლება."},409);
      st.pendingBy=1;st.pendingMultiplier=multiplier===1?2:3;
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,"active");
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "nardi_respond_double") {
      const sessionId=body?.sessionId,accept=body?.accept===true;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.pendingBy!==-1||!st.pendingMultiplier)return json({error:"კომპიუტერს ფსონი არ შეუთავაზებია."},409);
      let status="active",delta=0;
      if(accept){
        delta=Number(st.baseStake||0);
        st.cubeMultiplier=Number(st.pendingMultiplier);
        st.cubeOwner=1;
        st.pendingBy=null;st.pendingMultiplier=null;
      }else{
        st.over=true;st.winner=-1;st.dice=[];st.pendingBy=null;st.pendingMultiplier=null;status="lost";
      }
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,status,delta);
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "nardi_counter_se") {
      const sessionId=body?.sessionId;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.pendingBy!==-1||Number(st.pendingMultiplier)!==2||Number(st.cubeMultiplier||1)!==1||Number(st.baseStake||0)<1)
        return json({error:"სე ახლა მიუწვდომელია."},409);
      st.pendingBy=1;st.pendingMultiplier=3;st.cubeOwner=1;
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,"active");
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "nardi_ai") {
      const sessionId=body?.sessionId;
      if(typeof sessionId!=="string")return json({error:"სესიის ID არასწორია."},400);
      const expected=await nardiExpected(body,userId);
      if(!expected)return json({error:"ნარდის სესიის მდგომარეობა მოძველებულია ან არასწორია. განაახლე თამაში."},409);
      const st=expected.state;
      if(st.over)return json({error:"თამაში დასრულებულია."},409);
      if(st.pendingBy===1){
        const accept=nardiPip(st,-1)<=nardiPip(st,1)+30;
        let status="active",delta=0;
        if(accept){
          delta=Number(st.baseStake||0);
          st.cubeMultiplier=Number(st.pendingMultiplier||2);
          st.cubeOwner=-1;
          st.pendingBy=null;st.pendingMultiplier=null;
        }else{
          st.over=true;st.winner=1;st.dice=[];st.pendingBy=null;st.pendingMultiplier=null;status="won";
        }
        const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,status,delta);
        return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
      }
      if(st.pendingBy!==null)return json({error:"დაუ/სე უკვე მოლოდინშია."},409);
      if(st.turn!==-1)return json({error:"კომპიუტერის სვლა ჯერ არ არის."},409);
      if(!st.dice.length&&Number(st.cubeMultiplier||1)<3&&(Number(st.cubeOwner||0)===0||Number(st.cubeOwner||0)===-1)&&nardiPip(st,-1)+24<nardiPip(st,1)){
        st.pendingBy=-1;st.pendingMultiplier=Number(st.cubeMultiplier||1)===1?2:3;
        const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,"active");
        return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
      }
      // Roll and calculate the complete AI turn in one server request.
      // The client animates the dice while this authoritative calculation runs.
      if(!st.dice.length){
        const aiDie1=nardiDie(),aiDie2=nardiDie();
        st.dice=aiDie1===aiDie2?[aiDie1,aiDie1,aiDie1,aiDie1]:[aiDie1,aiDie2];
        st.lastAiDice=[...st.dice];
        if(!nardiMoves(st,-1).length){
          st.dice=[];st.turnRoll=[];st.turn=1;
        }
      }
      let guard=0;
      while(st.dice.length&&guard++<4){
        // nardiLegalMoves enforces the full move tree (including blocked points,
        // bar priority, both dice and the maximum number of playable dice).
        const opts=nardiLegalMoves(st,-1).filter(m=>nardiDest(st,-1,m.from,m.die).includes(m.to));
        if(!opts.length)break;
        const score=(m:{from:number;to:number;die:number})=>{
          const next=nardiClone(st);
          nardiApply(next,-1,m);
          let value=0;
          // Bearing off and hitting an opposing blot are the strongest priorities.
          value+=(next.off["-1"]-st.off["-1"])*160;
          value+=(next.bar["1"]-st.bar["1"])*110;
          // Prefer reducing the computer's pip count (race progress).
          value+=(nardiPip(st,-1)-nardiPip(next,-1))*2;
          // Reward making points and penalize leaving additional single checkers exposed.
          for(let i=0;i<24;i++){
            const before=st.pts[i]*-1,after=next.pts[i]*-1;
            if(before<2&&after>=2)value+=18;
            if(before>=2&&after<2)value-=12;
            if(before!==1&&after===1)value-=14;
            if(before===1&&after!==1)value+=5;
          }
          // A made point in the home board helps bearing off and blocks the opponent.
          for(let point=19;point<=24;point++){
            if(st.pts[point-1]!==-2&&next.pts[point-1]===-2)value+=7;
          }
          return value;
        };
        opts.sort((x,y)=>score(y)-score(x));
        const chosen=opts[0];
        // Final defensive validation immediately before mutating the board.
        if(!nardiDest(st,-1,chosen.from,chosen.die).includes(chosen.to))
          throw new Error("კომპიუტერის სვლა წესების შემოწმებამ დაბლოკა.");
        nardiApply(st,-1,chosen);if(st.over)break;
      }
      st.dice=[];st.turnRoll=[];if(!st.over)st.turn=1;
      const status=st.over?(st.winner===1?"won":"lost"):"active";
      const saved=await nardiSave(sessionId,userId,expected.version,expected.expectedState,st,status);
      return json({ok:true,...nardiPublic(saved.state,sessionId,saved.version),stake:Number(saved.stake||0),payout:Number(saved.payout||0),balance:Number(saved.balance||0)});
    }

    if (action === "admin_process_withdrawal") {
      const requestId = body?.requestId;
      const decision = body?.decision;
      const adminNote = typeof body?.adminNote === "string" ? body.adminNote.slice(0, 500) : "";
      if (typeof requestId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ||
          !["approved", "rejected"].includes(decision)) {
        return json({ error: "მოთხოვნის ID ან გადაწყვეტილება არასწორია." }, 400);
      }
      const { data: result, error: processError } = await admin.rpc("admin_process_aureon_withdrawal", {
        p_request_id: requestId,
        p_admin_id: userId,
        p_decision: decision,
        p_admin_note: adminNote,
      });
      if (processError || !result?.ok) {
        console.error("admin withdrawal decision:", processError);
        return json({ error: processError?.message || "გატანის მოთხოვნის დამუშავება ვერ მოხერხდა." }, 400);
      }
      return json({
        ok: true,
        result,
        message: decision === "approved"
          ? "მოთხოვნა დამტკიცდა. ეს არ ნიშნავს გადარიცხვას — თანხა ჯერ არ გაგზავნილა."
          : "მოთხოვნა უარყოფილია. რეზერვირებული ლიმიტი გათავისუფლდა; თანხა არ გადარიცხულა.",
      });
    }

    if (action === "admin_get_dashboard") {
      // Read-only admin dashboard. No balances, requests, or payouts are modified.
      const [usersResult, ledgerResult, houseResult, withdrawalsResult] = await Promise.all([
        admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
        admin.from("demo_credit_ledger")
          .select("id,user_id,entry_type,amount,created_at,description,reference_hash")
          .order("created_at", { ascending: false }).limit(5000),
        admin.from("aureon_house_ledger")
          .select("id,player_id,event_type,direction,amount,created_at,description")
          .order("created_at", { ascending: false }).limit(5000),
        admin.from("aureon_withdrawal_requests")
          .select("id,user_id,request_type,credits_requested,fee_credits,credits_net,wallet_address,network,status,tx_hash,admin_note,created_at,processed_at,processed_by")
          .order("created_at", { ascending: false }).limit(500),
      ]);
      if (usersResult.error || ledgerResult.error || houseResult.error || withdrawalsResult.error) {
        console.error("admin dashboard read:", usersResult.error || ledgerResult.error || houseResult.error || withdrawalsResult.error);
        return json({ error: "ადმინისტრატორის სტატისტიკის ჩატვირთვა ვერ მოხერხდა." }, 500);
      }
      const users = usersResult.data.users || [];
      const players = users.filter((u: any) => u.id !== userId);
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const activePlayers30d = players.filter((u: any) =>
        u.last_sign_in_at && new Date(u.last_sign_in_at).getTime() >= thirtyDaysAgo
      ).length;
      const ledger = ledgerResult.data || [];
      const house = houseResult.data || [];
      const withdrawals = withdrawalsResult.data || [];
      const sum = (rows: any[], predicate: (row: any) => boolean) =>
        rows.filter(predicate).reduce((total, row) => total + Number(row.amount || 0), 0);
      const stakes = sum(house, (r: any) => r.direction === "IN");
      const winnings = sum(house, (r: any) => r.direction === "OUT");
      const deposits = sum(ledger, (r: any) => r.entry_type === "testnet_credit" && Number(r.amount) > 0);
      const pending = withdrawals.filter((r: any) => r.status === "pending");
      const userEmailById = new Map(users.map((u: any) => [u.id, u.email || ""]));
      const recentActivity = [
        ...ledger.slice(0, 100).map((r: any) => ({
          id: r.id, type: r.entry_type, user_id: r.user_id, user_email: userEmailById.get(r.user_id) || "", amount: r.amount,
          created_at: r.created_at, description: r.description || r.entry_type
        })),
        ...withdrawals.slice(0, 100).map((r: any) => ({
          id: r.id, type: "withdrawal_" + r.status, user_id: r.user_id, user_email: userEmailById.get(r.user_id) || "",
          amount: r.credits_requested, created_at: r.created_at,
          description: r.request_type + " · " + r.status
        }))
      ].sort((a: any, b: any) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ).slice(0, 30);
      return json({
        ok: true,
        generatedAt: new Date().toISOString(),
        stats: {
          totalPlayers: players.length,
          activePlayers30d,
          totalDepositedDemoCredits: deposits,
          totalGameStakes: stakes,
          totalGameWinnings: winnings,
          netHouseDemoCredits: stakes - winnings,
          totalGameMovements: house.length,
          pendingWithdrawals: pending.length,
          totalWithdrawalRequests: withdrawals.length
        },
        withdrawals: withdrawals.slice(0, 100).map((r: any) => ({ ...r, user_email: userEmailById.get(r.user_id) || "", processed_by_email: r.processed_by ? (userEmailById.get(r.processed_by) || "") : "" })),
        recentActivity,
        notes: {
          finance: "ყველა თანხა DEMO_AUC/სატესტო კრედიტია და არ წარმოადგენს რეალურ ფულად შემოსავალს.",
          withdrawals: "გატანის მოთხოვნები მხოლოდ სანახავია. რეალური ფულადი გატანა და ავტომატური გადახდა გამორთულია."
        }
      });
    }

    if (action === "admin_verify_sepolia" || action === "admin_verify_treasury_test") {
      const txHash = body?.txHash;
      if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
        return json({ error: "ტრანზაქციის Hash არასწორია." }, 400);
      }
      const chainId = await rpc("eth_chainId", []);
      if (String(chainId).toLowerCase() !== CHAIN_ID) {
        return json({ error: "სერვერი Sepolia ქსელთან არ არის დაკავშირებული." }, 503);
      }
      const [tx, receipt, latestHex] = await Promise.all([
        rpc("eth_getTransactionByHash", [txHash]),
        rpc("eth_getTransactionReceipt", [txHash]),
        rpc("eth_blockNumber", []),
      ]);
      if (!tx || !receipt) {
        return json({ verified: false, credited: false, message: "ტრანზაქცია ჯერ არ მოიძებნა ან ბლოკში არ მოხვედრილა.", confirmations: 0, required: REQUIRED_CONFIRMATIONS });
      }
      if (receipt.status !== "0x1") return json({ error: "ტრანზაქცია წარუმატებელია." }, 400);
      const value = BigInt(tx.value || "0x0");
      if (value <= 0n) return json({ error: "ტრანზაქციაში ETH თანხა ვერ დადასტურდა." }, 400);
      const treasuryAddress = "0xe911afbf2f2364b7c5038c2b7f0c213af47fb345";
      if (action === "admin_verify_treasury_test" &&
          (!tx.to || tx.to.toLowerCase() !== treasuryAddress.toLowerCase())) {
        return json({ error: "ტრანზაქციის მიმღები AUREON-ის სატესტო სახაზინო მისამართს არ ემთხვევა." }, 403);
      }
      const blockNumber = Number(BigInt(receipt.blockNumber));
      const latestBlock = Number(BigInt(latestHex));
      const confirmations = Math.max(0, latestBlock - blockNumber + 1);
      if (confirmations < REQUIRED_CONFIRMATIONS) {
        return json({ verified: false, credited: false, message: "ტრანზაქცია ნაპოვნია, მაგრამ ჯერ საკმარისი დადასტურებები არ აქვს.", confirmations, required: REQUIRED_CONFIRMATIONS });
      }
      return json({
        verified: true,
        credited: false,
        amountETH: ethers.formatEther(value),
        blockNumber,
        confirmations,
        senderWallet: tx.from,
        recipientWallet: tx.to,
        treasuryAddress: action === "admin_verify_treasury_test" ? treasuryAddress : undefined,
        network: "Sepolia",
        message: "ტრანზაქცია დადასტურებულია. ეს ადმინისტრატორის ტექნიკური შემოწმებაა; კრედიტები არ დარიცხულა და თანხა არ გადარიცხულა.",
      });
    }

    if (action === "create_wallet_challenge") {
      if (typeof body.walletAddress !== "string" || !ethers.isAddress(body.walletAddress)) {
        return json({ error: "საფულის მისამართი არასწორია." }, 400);
      }
      const walletAddress = ethers.getAddress(body.walletAddress);
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(24)))
        .map((b) => b.toString(16).padStart(2, "0")).join("");
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + 5 * 60 * 1000);
      const message = [
        "AUREON Wallet Ownership Verification",
        "",
        "მომხმარებელი ადასტურებს საფულის მფლობელობას AUREON-ზე.",
        "Domain: " + DOMAIN,
        "Wallet: " + walletAddress,
        "Chain ID: 11155111 (Sepolia)",
        "Nonce: " + nonce,
        "Issued At: " + issuedAt.toISOString(),
        "Expiration Time: " + expiresAt.toISOString(),
        "",
        "ეს არის მხოლოდ ტექსტური ხელმოწერა. ტრანზაქცია ან გადარიცხვა არ სრულდება.",
      ].join("\n");

      const { data, error } = await admin.from("wallet_link_challenges").insert({
        user_id: userId,
        wallet_address: walletAddress,
        message,
        nonce,
        expires_at: expiresAt.toISOString(),
      }).select("id").single();
      if (error || !data) {
        console.error("challenge insert:", error);
        return json({ error: "ვერ შეიქმნა დადასტურების კოდი." }, 500);
      }
      return json({ ok: true, challengeId: data.id, nonce, message, expiresAt: expiresAt.toISOString() });
    }

    if (action === "verify_wallet_signature") {
      const { walletAddress, nonce, signature } = body ?? {};
      if (typeof walletAddress !== "string" || !ethers.isAddress(walletAddress) ||
          typeof nonce !== "string" || typeof signature !== "string") {
        return json({ error: "ხელმოწერის მონაცემები არასწორია." }, 400);
      }
      const normalized = ethers.getAddress(walletAddress);
      const { data: challenge, error } = await admin.from("wallet_link_challenges")
        .select("id,message,wallet_address,expires_at,consumed_at")
        .eq("user_id", userId).eq("nonce", nonce)
        .maybeSingle();
      if (error || !challenge || challenge.consumed_at ||
          new Date(challenge.expires_at).getTime() <= Date.now() ||
          challenge.wallet_address.toLowerCase() !== normalized.toLowerCase()) {
        return json({ error: "დადასტურების კოდი არასწორია ან ვადაგასულია. თავიდან სცადე." }, 400);
      }
      let signer: string;
      try {
        signer = ethers.verifyMessage(challenge.message, signature);
      } catch {
        return json({ error: "საფულის ხელმოწერა ვერ გადამოწმდა." }, 400);
      }
      if (signer.toLowerCase() !== normalized.toLowerCase()) {
        return json({ error: "ხელმოწერა ამ საფულის მისამართს არ ეკუთვნის." }, 403);
      }
      const { data: consumed, error: consumeError } = await admin.rpc("consume_wallet_link_challenge", {
        p_challenge_id: challenge.id,
        p_user_id: userId,
        p_wallet_address: normalized,
      });
      if (consumeError) {
        console.error("consume challenge:", consumeError);
        return json({ error: "საფულის მიბმა ვერ დასრულდა." }, 500);
      }
      if (consumed !== true) return json({ error: "კოდი უკვე გამოყენებულია ან ვადაგასულია." }, 409);
      return json({ ok: true, walletVerified: true, walletAddress: normalized, message: "საფულის მფლობელობა დადასტურებულია." });
    }


    if (action === "get_royal777_state") {
      const [{ data: account, error: accountError }, { data: royalState, error: royalStateError }] = await Promise.all([
        admin.from("demo_credit_accounts").select("balance").eq("user_id", userId).maybeSingle(),
        admin.from("aureon_royal_state").select("free_spins,last_bet").eq("user_id", userId).maybeSingle(),
      ]);
      if (accountError || royalStateError) {
        console.error("Royal state load:", accountError || royalStateError);
        return json({ error: "ROYAL 777-ის AUREON მონაცემები ვერ ჩაიტვირთა." }, 500);
      }
      if (!account) return json({ error: "AUREON ანგარიში ვერ მოიძებნა." }, 409);
      return json({ ok: true, balance: account.balance, freeSpins: royalState?.free_spins || 0, lastBet: royalState?.last_bet || 5 });
    }


    if (action === "get_pharaoh_state") {
      const [{ data: account, error: accountError }, jackpotPools] = await Promise.all([
        admin.from("demo_credit_accounts").select("balance").eq("user_id", userId).maybeSingle(),
        readPharaohJackpotPools(),
      ]);
      if (accountError) {
        console.error("PHARAOH account load:", accountError);
        return json({ error: "AUREON ბალანსი ვერ ჩაიტვირთა." }, 500);
      }
      if (!account) return json({ error: "AUREON ანგარიში ვერ მოიძებნა." }, 409);
      return json({ ok: true, balance: account.balance, jackpotPools });
    }

    if (action === "play_pharaoh_round") {
      const stake = Number(body?.stake);
      const roundId = body?.roundId;
      const paylines = pharaohValidatePaylines(body?.paylines);
      if (!Number.isSafeInteger(stake) ||
          ![5,10,20,25,50,100,250,500,1000].includes(stake) ||
          !paylines ||
          typeof roundId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId)) {
        return json({ error: "PHARAOH-ის ფსონი, ხაზები ან თამაშის იდენტიფიკატორი არასწორია." }, 400);
      }

      const grid = pharaohGrid();
      const evaluated = evaluatePharaohGrid(grid, stake, paylines);
      const jackpot = rollPharaohJackpot(stake);
      const pyramid = jackpot ? null :
        (pharaohRandomIndex(1_000_000) < 25_000 ? createPharaohPyramid() : null);
      const outcome = {
        game: "AUREON_PHARAOH",
        grid,
        paylines,
        winningLines: evaluated.winningLines,
        totalWin: evaluated.totalWin,
        jackpot,
        pyramid,
      };

      const { data: settled, error: settleError } = await admin.rpc("settle_aureon_pharaoh_round", {
        p_user_id: userId,
        p_round_id: roundId,
        p_stake: stake,
        p_win_amount: evaluated.totalWin,
        p_outcome: outcome,
      });
      if (settleError || !settled) {
        console.error("PHARAOH round settlement:", settleError);
        const message = (settleError?.message || "").toLowerCase();
        const status = message.includes("insufficient") ? 409 : 500;
        return json({
          error: status === 409
            ? "AUREON ბალანსი საკმარისი არ არის ამ ფსონისთვის."
            : "PHARAOH-ის შედეგი ვერ ჩაირიცხა. ბალანსი უცვლელია.",
        }, status);
      }
      const savedOutcome = settled.outcome || outcome;
      let jackpotPools: Record<string, number> = {};
      try { jackpotPools = await readPharaohJackpotPools(); }
      catch (poolError) { console.error("PHARAOH jackpot pools:", poolError); }
      return json({
        ok: true,
        roundId: settled.round_id,
        grid: savedOutcome.grid,
        winningLines: savedOutcome.winningLines || [],
        winAmount: Number(settled.win_amount || 0),
        balance: Number(settled.balance || 0),
        jackpot: !!savedOutcome.jackpot,
        pyramidAvailable: !!savedOutcome.pyramid,
        jackpotPools,
        replayed: settled.replayed === true,
      });
    }

    if (action === "reveal_pharaoh_jackpot_card") {
      const roundId = body?.roundId;
      const cardIndex = Number(body?.cardIndex);
      if (typeof roundId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId) ||
          !Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex > 11) {
        return json({ error: "ჯეკპოტის ბარათის არჩევანი არასწორია." }, 400);
      }
      const { data: reveal, error: revealError } = await admin.rpc("reveal_aureon_pharaoh_jackpot_card", {
        p_user_id: userId,
        p_round_id: roundId,
        p_card_index: cardIndex,
      });
      if (revealError || !reveal) {
        console.error("PHARAOH jackpot reveal:", revealError);
        return json({ error: "ჯეკპოტის ბარათი ვერ გაიხსნა." }, 400);
      }
      let jackpotPools: Record<string, number> = {};
      try { jackpotPools = await readPharaohJackpotPools(); }
      catch (poolError) { console.error("PHARAOH jackpot pools:", poolError); }
      return json({ ok: true, ...reveal, jackpotPools });
    }

    if (action === "claim_pharaoh_pyramid") {
      const roundId = body?.roundId;
      const cardIndex = Number(body?.cardIndex);
      if (typeof roundId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId) ||
          !Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex > 2) {
        return json({ error: "პირამიდის არჩევანი არასწორია." }, 400);
      }
      const { data: claim, error: claimError } = await admin.rpc("claim_aureon_pharaoh_pyramid", {
        p_user_id: userId,
        p_round_id: roundId,
        p_card_index: cardIndex,
      });
      if (claimError || !claim) {
        console.error("PHARAOH pyramid claim:", claimError);
        return json({ error: "პირამიდის ჯილდო ვერ ჩაირიცხა." }, 400);
      }
      return json({ ok: true, ...claim });
    }

    if (action === "play_royal777_round") {
      const requestedStake = Number(body?.stake);
      const useFreeSpin = body?.useFreeSpin === true;
      const roundId = body?.roundId;
      if (!Number.isSafeInteger(requestedStake) ||
          ![5,10,20,25,50,100,250,500,1000].includes(requestedStake) ||
          typeof roundId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId)) {
        return json({ error: "ROYAL 777-ის ფსონი ან თამაშის იდენტიფიკატორი არასწორია." }, 400);
      }

      let royalState: any = null;
      if (useFreeSpin) {
        const stateResult = royalStatePrefetch || await admin
          .from("aureon_royal_state").select("free_spins,last_bet").eq("user_id", userId).maybeSingle();
        royalState = stateResult.data;
        if (stateResult.error) {
          console.error("Royal state read:", stateResult.error);
          return json({ error: "უფასო ტრიალების სტატუსი ვერ შემოწმდა." }, 500);
        }
      }
      const effectiveStake = useFreeSpin ? (royalState?.last_bet || 5) : requestedStake;
      const grid = royalGrid();
      const evaluated = evaluateRoyalGrid(grid, effectiveStake);
      const outcome = {
        game: "ROYAL_777",
        grid,
        wins: evaluated.wins,
        marked: evaluated.marked,
        scatterCount: evaluated.sc,
        totalWin: evaluated.winAmount,
      };
      const { data: settled, error: settleError } = await admin.rpc("settle_aureon_royal_round", {
        p_user_id: userId,
        p_round_id: roundId,
        p_stake: effectiveStake,
        p_win_amount: evaluated.winAmount,
        p_outcome: outcome,
        p_use_free_spin: useFreeSpin,
        p_award_free_spins: evaluated.sc >= 3 ? 10 : 0,
      });
      if (settleError || !settled) {
        console.error("Royal round settlement:", settleError);
        const message = (settleError?.message || "").toLowerCase();
        const status = message.includes("insufficient") ? 409 :
          (message.includes("free spin") || message.includes("free-spin") || message.includes("stake does not match") ? 409 : 500);
        return json({ error: status === 409
          ? (message.includes("free") ? "უფასო ტრიალის მდგომარეობა შეიცვალა. განაახლე თამაში." : "AUREON ბალანსი საკმარისი არ არის ამ ფსონისთვის.")
          : "ROYAL 777-ის შედეგი ვერ ჩაირიცხა. ბალანსი უცვლელია." }, status);
      }
      const savedOutcome = settled.outcome || outcome;
      return json({
        ok: true,
        roundId: settled.round_id,
        grid: savedOutcome.grid,
        wins: savedOutcome.wins || [],
        marked: savedOutcome.marked || [],
        scatterCount: savedOutcome.scatterCount || 0,
        winAmount: settled.win_amount,
        balance: settled.balance,
        freeSpins: settled.free_spins || 0,
        lastBet: settled.last_bet || effectiveStake,
        isFreeSpin: settled.is_free_spin,
        replayed: settled.replayed,
      });
    }

    if (action === "play_game_round") {
      const stake = Number(body?.stake);
      const selectedLines = body?.selectedLines;
      const roundId = body?.roundId;
      if (!Number.isSafeInteger(stake) || ![5, 10, 20, 25, 50, 100, 250, 500, 1000].includes(stake) ||
          !Array.isArray(selectedLines) || selectedLines.length < 1 || selectedLines.length > 3 ||
          selectedLines.some((n: unknown) => !Number.isInteger(n) || ![0, 1, 2].includes(n as number)) ||
          new Set(selectedLines).size !== selectedLines.length ||
          typeof roundId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId)) {
        return json({ error: "ფსონის, ხაზების ან თამაშის იდენტიფიკატორი არასწორია." }, 400);
      }

      const grid = createServerGrid();
      const evaluated = evaluateServerGrid(grid, stake, selectedLines);
      const outcome = {
        grid,
        selectedLines,
        marked: evaluated.marked,
        winningRows: evaluated.winningRows,
        jokerHit: evaluated.jokerHit,
      };
      const { data: settled, error: settleError } = await admin.rpc("settle_aureon_game_round", {
        p_user_id: userId,
        p_round_id: roundId,
        p_stake: stake,
        p_win_amount: evaluated.winAmount,
        p_outcome: outcome,
      });
      if (settleError || !settled) {
        console.error("game round settlement:", settleError);
        const message = settleError?.message || "თამაშის შედეგის სერვერზე შენახვა ვერ მოხერხდა.";
        const status = message.toLowerCase().includes("insufficient") ? 409 : 500;
        return json({ error: status === 409 ? "არასაკმარისი კრედიტებია." : "თამაშის შედეგი ვერ დამუშავდა. ბალანსი არ შეცვლილა." }, status);
      }
      return json({
        ok: true,
        roundId: settled.round_id,
        grid: settled.outcome.grid,
        selectedLines: settled.outcome.selectedLines,
        marked: settled.outcome.marked,
        winningRows: settled.outcome.winningRows,
        jokerHit: settled.outcome.jokerHit,
        winAmount: settled.win_amount,
        balance: settled.balance,
        replayed: settled.replayed,
      });
    }




    if (action === "blackjack_resume") {
      const {data:round,error:roundError}=await admin.from("aureon_blackjack_rounds")
        .select("round_id,state,stake,status,payout").eq("user_id",userId).eq("status","active")
        .order("created_at",{ascending:false}).limit(1).maybeSingle();
      if(roundError)return json({error:"აქტიური Blackjack ხელის აღდგენა ვერ მოხერხდა."},500);
      if(!round)return json({ok:true,active:false});
      return json({ok:true,active:true,roundId:round.round_id,stake:Number(round.stake),state:bjPublic(round.state,false),status:"active"});
    }

    if (action === "get_blackjack_state") {
      const {data:account,error:accountError}=await admin.from("demo_credit_accounts")
        .select("balance,withdrawable_balance,free_spin_balance").eq("user_id",userId).maybeSingle();
      if(accountError||!account)return json({error:"AUREON ბალანსი ვერ ჩაიტვირთა."},500);
      const freeSpinBalance=Number(account.free_spin_balance||0);
      const withdrawableBalance=Number(account.withdrawable_balance||0);
      return json({ok:true,balance:freeSpinBalance+withdrawableBalance,playableBalance:freeSpinBalance+withdrawableBalance,freeSpinBalance,withdrawableBalance,totalBalance:Number(account.balance||0)});
    }

    if (action === "blackjack_start") {
      const stake=Number(body?.stake),roundId=body?.roundId;
      if(!Number.isSafeInteger(stake)||stake<2||stake>500||stake%2!==0||
         typeof roundId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(roundId)){
        return json({error:"ფსონი უნდა იყოს ლუწი რიცხვი 2-დან 500 AUC-მდე."},400);
      }
      const deck=bjDeck(),st={deck,player:[deck.pop()!,deck.pop()!],dealer:[deck.pop()!,deck.pop()!],outcome:null};
      const {data:started,error}=await admin.rpc("aureon_blackjack_commit",{
        p_user_id:userId,p_round_id:roundId,p_expected_state:null,p_new_state:st,
        p_stake_delta:stake,p_payout:0,p_status:"active",p_event:"bet"
      });
      if(error||!started){
        const msg=error?.message||"ფსონი ვერ დარეგისტრირდა.";
        return json({error:msg.toLowerCase().includes("insufficient")?"არასაკმარისი withdrawable AUC ბალანსია.": "ფსონის რეგისტრაცია ვერ მოხერხდა."},409);
      }
      if(bjNatural(st.player)||bjNatural(st.dealer)){
        const old=started.state;
        let payout=0,outcome="loss";
        if(bjNatural(st.player)&&bjNatural(st.dealer)){payout=stake;outcome="push";}
        else if(bjNatural(st.player)){payout=stake*2.5;outcome="blackjack";}
        const settled=await bjFinish(userId,roundId,old,st,0,payout,outcome);
        return json({...settled,stake,balance:settled.balance});
      }
      return json({ok:true,roundId,state:bjPublic(st,false),stake,balance:Number(started.balance||0),status:"active"});
    }

    if (action === "blackjack_action") {
      const roundId=body?.roundId,move=body?.move;
      if(typeof roundId!=="string"||!["hit","stand","double"].includes(move))return json({error:"მოქმედება არასწორია."},400);
      const {data:round,error:roundError}=await admin.from("aureon_blackjack_rounds").select("state,stake,status,payout").eq("round_id",roundId).eq("user_id",userId).maybeSingle();
      if(roundError||!round)return json({error:"აქტიური Blackjack ხელი ვერ მოიძებნა."},404);
      if(round.status!=="active")return json({ok:true,roundId,state:bjPublic(round.state,true),stake:Number(round.stake),payout:Number(round.payout),status:"finished",replayed:true});
      const old=round.state,st=structuredClone(old);
      let extra=0;
      if(move==="hit"){
        if(!st.deck.length)return json({error:"ბარათების დასტა ამოიწურა."},409);
        st.player.push(st.deck.pop());
        if(bjTotal(st.player)>21)return json(await bjFinish(userId,roundId,old,st,0,0,"loss"));
        return json(await bjSaveActive(userId,roundId,old,st,0,Number(round.stake)));
      }
      if(move==="double"){
        if(st.player.length!==2)return json({error:"Double Down შესაძლებელია მხოლოდ პირველ ორ ბარათზე."},409);
        extra=Number(round.stake);
      }
      if(move==="double"){
        if(!st.deck.length)return json({error:"ბარათების დასტა ამოიწურა."},409);
        st.player.push(st.deck.pop());
      }
      const outcome=await bjDealerPlay(st),totalStake=Number(round.stake)+extra;
      const payout=outcome==="win"?totalStake*2:outcome==="push"?totalStake:0;
      return json(await bjFinish(userId,roundId,old,st,extra,payout,outcome));
    }

    if (action === "get_treasure_options") {
      const { data: options, error: optionsError } = await admin.rpc("get_aureon_treasure_options", {
        p_user_id: userId,
      });
      if (optionsError || !options) {
        console.error("treasure options:", optionsError);
        return json({ error: "საგანძურის ჯილდოების შემოწმება ვერ მოხერხდა." }, 500);
      }
      return json({
        ok: true,
        eligible: options.eligible === true,
        wins: Number(options.wins || 0),
        requiredWins: Number(options.requiredWins || 8),
        prizes: Array.isArray(options.prizes) ? options.prizes.map(Number) : [],
      });
    }

    if (action === "claim_treasure") {
      const claimId = body?.claimId;
      const chestIndex = Number(body?.chestIndex);
      if (typeof claimId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(claimId) ||
          !Number.isInteger(chestIndex) || ![0, 1, 2].includes(chestIndex)) {
        return json({ error: "სკივრის არჩევანი ან მოთხოვნის იდენტიფიკატორი არასწორია." }, 400);
      }
      const { data: claim, error: claimError } = await admin.rpc("claim_aureon_treasure", {
        p_user_id: userId,
        p_claim_id: claimId,
        p_chest_index: chestIndex,
      });
      if (claimError || !claim) {
        console.error("treasure claim:", claimError);
        const message = claimError?.message || "";
        const status = message.toLowerCase().includes("not ready") ? 409 : 500;
        return json({
          error: status === 409
            ? "საგანძური ჯერ არ გახსნილა. საჭიროა 8 მოგებული თამაში."
            : "სკივრის ჯილდო ვერ ჩაირიცხა. ბალანსი არ შეცვლილა.",
        }, status);
      }
      return json({
        ok: true,
        claimId: claim.claim_id,
        rewardAmount: Number(claim.reward_amount),
        balance: Number(claim.balance),
        replayed: claim.replayed === true,
      });
    }

    if (action === "get_withdrawal_eligibility") {
      const { data: eligibility, error: eligibilityError } = await admin.rpc("get_aureon_withdrawal_eligibility", {
        p_user_id: userId,
      });
      if (eligibilityError || !eligibility) {
        console.error("withdrawal eligibility:", eligibilityError);
        return json({ error: "გატანის ხელმისაწვდომი ბალანსის შემოწმება ვერ მოხერხდა." }, 500);
      }
      return json({ ok: true, eligibility });
    }

    if (action === "get_auto_payout_status") {
      const { data: payoutStatus, error: payoutStatusError } = await admin.rpc("aureon_get_payout_system_status");
      if (payoutStatusError || !payoutStatus) {
        console.error("auto payout status:", payoutStatusError);
        return json({ error: "ავტომატური გატანის სტატუსის შემოწმება ვერ მოხერხდა." }, 500);
      }
      return json({
        ok: true,
        payoutStatus,
        message: payoutStatus.payouts_enabled === true
          ? "გადახდის კონფიგურაცია ჩართულია; კონკრეტული მოთხოვნა მაინც გადის ყველა უსაფრთხოების შემოწმებას."
          : "ავტომატური გადახდა ჯერ გამორთულია. DEMO_AUC კრედიტები რეალურ ფულად არ გადაირიცხება.",
      });
    }

    if (action === "get_withdrawal_requests") {
      const { data: requests, error: historyError } = await admin.from("aureon_withdrawal_requests")
        .select("id,request_type,credits_requested,fee_credits,credits_net,wallet_address,network,status,tx_hash,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (historyError) {
        console.error("withdrawal history:", historyError);
        return json({ error: "გატანის მოთხოვნების ისტორია ვერ ჩაიტვირთა." }, 500);
      }
      return json({ ok: true, requests: requests || [] });
    }

    if (action === "create_withdrawal_request") {
      const requestType = ["deposit_refund", "game_winnings"].includes(body?.requestType)
        ? body.requestType
        : "balance";
      const credits = Number(body?.credits);
      if (!Number.isSafeInteger(credits) || credits < 1) {
        return json({ error: "შეიყვანე მინიმუმ 1 AUC." }, 400);
      }
      const { data: walletLink, error: walletError } = await admin.from("user_wallet_links")
        .select("wallet_address").eq("user_id", userId).maybeSingle();
      if (walletError) return json({ error: "შენახული საფულის შემოწმება ვერ მოხერხდა." }, 500);
      if (!walletLink?.wallet_address) {
        return json({ error: "ჯერ დაადასტურე საფულის მფლობელობა AUREON ანგარიშში." }, 403);
      }
      // Multiple approved requests are allowed. The database RPC atomically reserves
      // the cumulative amount and rejects requests exceeding the remaining balance.
      const { data: request, error: requestError } = await admin.rpc("create_aureon_withdrawal_request", {
        p_user_id: userId,
        p_request_type: requestType,
        p_credits: credits,
      });
      if (requestError) {
        console.error("withdrawal request:", requestError);
        return json({ error: requestError.message || "გატანის მოთხოვნა ვერ შეიქმნა." }, 400);
      }
      return json({
        ok: true,
        request,
        message: "მოთხოვნა მიღებულია. თანხა ჯერ არ გადარიცხულა; სატესტო გადახდა გამორთულია.",
      });
    }

    // AUREON treasury testnet verification. This verifies only; it does not credit funds.
    if (action === "verify_treasury_deposit") {
      const txHash = body?.txHash;
      if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
        return json({ error: "ტრანზაქციის Hash არასწორია." }, 400);
      }
      const { data: link, error: linkError } = await admin.from("user_wallet_links")
        .select("wallet_address").eq("user_id", userId).maybeSingle();
      if (linkError) return json({ error: "ვერ მოხერხდა დადასტურებული საფულის მოძებნა." }, 500);
      if (!link?.wallet_address) return json({ error: "wallet_not_linked", message: "ჯერ დაადასტურე შენი პირადი საფულის მფლობელობა." }, 403);
      const senderWallet = ethers.getAddress(link.wallet_address);
      const treasuryAddress = ethers.getAddress("0xe911afbf2f2364b7c5038c2b7f0c213af47fb345");

      const chainId = await rpc("eth_chainId", []);
      if (String(chainId).toLowerCase() !== CHAIN_ID) {
        return json({ error: "სერვერი Sepolia ქსელთან არ არის დაკავშირებული." }, 503);
      }
      const [tx, receipt, latestHex] = await Promise.all([
        rpc("eth_getTransactionByHash", [txHash]),
        rpc("eth_getTransactionReceipt", [txHash]),
        rpc("eth_blockNumber", []),
      ]);
      if (!tx || !receipt) return json({ verified: false, credited: false, message: "ტრანზაქცია ჯერ არ მოიძებნა ან ბლოკში არ მოხვედრილა.", confirmations: 0, required: REQUIRED_CONFIRMATIONS });
      if (receipt.status !== "0x1") return json({ error: "ტრანზაქცია წარუმატებელია." }, 400);
      if (!tx.from || tx.from.toLowerCase() !== senderWallet.toLowerCase()) {
        return json({ error: "ტრანზაქციის გამგზავნი არ ემთხვევა შენს AUREON ანგარიშზე მიბმულ საფულეს." }, 403);
      }
      if (!tx.to || tx.to.toLowerCase() !== treasuryAddress.toLowerCase()) {
        return json({ error: "ტრანზაქციის მიმღები არ ემთხვევა AUREON-ის სატესტო სახაზინო საფულეს." }, 403);
      }
      const value = BigInt(tx.value || "0x0");
      if (value <= 0n) return json({ error: "ტრანზაქციაში მიღებული ETH ვერ დადასტურდა." }, 400);
      const blockNumber = Number(BigInt(receipt.blockNumber));
      const latestBlock = Number(BigInt(latestHex));
      const confirmations = Math.max(0, latestBlock - blockNumber + 1);
      if (confirmations < REQUIRED_CONFIRMATIONS) {
        return json({ verified: false, credited: false, message: "ტრანზაქცია ნაპოვნია, მაგრამ ჯერ საკმარისი დადასტურებები არ აქვს.", confirmations, required: REQUIRED_CONFIRMATIONS });
      }

      // Demo-only rate: 0.001 Sepolia ETH = 100 non-redeemable demo credits.
      // 1 credit = 10^13 wei. Round down to whole credits.
      const creditAmountBig = value / 10_000_000_000_000n;
      if (creditAmountBig <= 0n) {
        return json({ error: "გადარიცხული თანხა მინიმალურ სატესტო კრედიტზე ნაკლებია." }, 400);
      }
      if (creditAmountBig > BigInt(Number.MAX_SAFE_INTEGER)) {
        return json({ error: "სატესტო კრედიტების რაოდენობა დასაშვებ ზღვარს აჭარბებს." }, 400);
      }

      const { data: newBalance, error: creditError } = await admin.rpc("credit_verified_sepolia_demo", {
        p_user_id: userId,
        p_tx_hash: txHash,
        p_credit_amount: Number(creditAmountBig),
        p_block_number: blockNumber,
      });
      if (creditError) {
        console.error("demo credit RPC:", creditError);
        if (creditError.code === "23505") {
          return json({ verified: true, credited: false, error: "ეს ტრანზაქცია უკვე გამოყენებულია და კრედიტები მეორედ არ ჩაირიცხება." }, 409);
        }
        return json({ verified: true, credited: false, error: "ტრანზაქცია დადასტურდა, მაგრამ სატესტო კრედიტების ჩარიცხვა ვერ დასრულდა. Hash შეინახე და მხარდაჭერას მიმართე." }, 500);
      }

      return json({
        verified: true,
        credited: true,
        amountETH: ethers.formatEther(value),
        creditedAmount: Number(creditAmountBig),
        demoCreditBalance: newBalance,
        rate: "0.001 Sepolia ETH = 100 demo credits",
        txHash,
        blockNumber,
        confirmations,
        senderWallet,
        treasuryAddress,
        network: "Sepolia",
        message: "Sepolia სატესტო გადარიცხვა დადასტურებულია და დემო-კრედიტები ჩაირიცხა. კრედიტებს რეალური ფულადი ღირებულება და გატანის ფუნქცია არ აქვს.",
      });
    }

    // Backward-compatible default action: server-side Sepolia transaction verification.
    const txHash = body?.txHash;
    if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return json({ error: "ტრანზაქციის Hash არასწორია." }, 400);
    }
    const { data: link, error: linkError } = await admin.from("user_wallet_links")
      .select("wallet_address").eq("user_id", userId).maybeSingle();
    if (linkError) return json({ error: "ვერ მოხერხდა დადასტურებული საფულის მოძებნა." }, 500);
    if (!link?.wallet_address) return json({ error: "wallet_not_linked", message: "ჯერ დაადასტურე საფულის მფლობელობა." }, 403);
    const walletAddress = link.wallet_address;
    if (body.walletAddress && String(body.walletAddress).toLowerCase() !== walletAddress.toLowerCase()) {
      return json({ error: "მოთხოვნილი მისამართი ანგარიშზე დადასტურებულ საფულეს არ ემთხვევა." }, 403);
    }

    const chainId = await rpc("eth_chainId", []);
    if (String(chainId).toLowerCase() !== CHAIN_ID) {
      return json({ error: "სერვერი Sepolia ქსელთან არ არის დაკავშირებული." }, 503);
    }
    const [tx, receipt, latestHex] = await Promise.all([
      rpc("eth_getTransactionByHash", [txHash]),
      rpc("eth_getTransactionReceipt", [txHash]),
      rpc("eth_blockNumber", []),
    ]);
    if (!tx || !receipt) return json({ verified: false, message: "ტრანზაქცია ჯერ არ მოიძებნა ან ბლოკში არ მოხვედრილა.", confirmations: 0, required: REQUIRED_CONFIRMATIONS });
    if (receipt.status !== "0x1") return json({ error: "ტრანზაქცია წარუმატებელია." }, 400);
    if (!tx.to || tx.to.toLowerCase() !== walletAddress.toLowerCase()) {
      return json({ error: "ტრანზაქციის მიმღები არ ემთხვევა ანგარიშზე დადასტურებულ საფულეს." }, 403);
    }
    const value = BigInt(tx.value || "0x0");
    if (value <= 0n) return json({ error: "ტრანზაქციაში მიღებული ETH ვერ დადასტურდა." }, 400);
    const blockNumber = Number(BigInt(receipt.blockNumber));
    const latestBlock = Number(BigInt(latestHex));
    const confirmations = Math.max(0, latestBlock - blockNumber + 1);
    if (confirmations < REQUIRED_CONFIRMATIONS) {
      return json({ verified: false, message: "ტრანზაქცია ნაპოვნია, მაგრამ ჯერ საკმარისი დადასტურებები არ აქვს.", confirmations, required: REQUIRED_CONFIRMATIONS });
    }
    return json({
      verified: true,
      credited: false,
      amountETH: ethers.formatEther(value),
      blockNumber,
      confirmations,
      walletAddress,
      network: "Sepolia",
      message: "ტრანზაქცია სერვერზე დადასტურებულია. კრედიტები არ დარიცხულა.",
    });
  } catch (error) {
    console.error("AUREON hyper-function:", error);
    return json({ error: error instanceof Error ? error.message : "შიდა სერვერული შეცდომა." }, 500);
  }
});
