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

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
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
    const { data: authData, error: authError } = await authClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "სესია არავალიდურია. თავიდან შედი ანგარიშში." }, 401);
    const userId = authData.user.id;
    const body = await req.json();
    const action = body?.action;

    // Check both roles independently: a dual-role account may use player and admin features.
    const { data: adminRow, error: adminLookupError } = await admin
      .from("aureon_admin_users").select("user_id").eq("user_id", userId).maybeSingle();
    if (adminLookupError) {
      console.error("admin role lookup:", adminLookupError);
      return json({ error: "ანგარიშის როლის შემოწმება ვერ მოხერხდა." }, 500);
    }
    const isAureonAdmin = !!adminRow;

    const { data: playerRow, error: playerLookupError } = await admin
      .from("player_profiles").select("user_id").eq("user_id", userId).maybeSingle();
    if (playerLookupError) {
      console.error("player profile lookup:", playerLookupError);
      return json({ error: "მოთამაშის პროფილის შემოწმება ვერ მოხერხდა." }, 500);
    }
    const isAureonPlayer = !!playerRow;

    if (action === "admin_check") {
      return isAureonAdmin
        ? json({ ok: true, isAdmin: true })
        : json({ error: "ამ ანგარიშს ადმინისტრატორის უფლება არ აქვს." }, 403);
    }
    // Admin-only accounts stay restricted; accounts with an actual player profile
    // can also use player actions without losing their administrator privileges.
    if (isAureonAdmin && !isAureonPlayer && !["admin_verify_sepolia", "admin_verify_treasury_test", "admin_get_dashboard", "admin_process_withdrawal"].includes(action)) {
      return json({ error: "ადმინისტრატორის ანგარიში მოთამაშის ფუნქციებს ვერ გამოიყენებს." }, 403);
    }
    if (!isAureonAdmin && typeof action === "string" && action.startsWith("admin_")) {
      return json({ error: "ადმინისტრატორის უფლება არ გაქვს." }, 403);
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
      const requestType = body?.requestType;
      const credits = Number(body?.credits);
      if (!["deposit_refund", "game_winnings"].includes(requestType) ||
          !Number.isSafeInteger(credits) || credits <= 1) {
        return json({ error: "გატანის ტიპი ან კრედიტების რაოდენობა არასწორია." }, 400);
      }
      const { data: walletLink, error: walletError } = await admin.from("user_wallet_links")
        .select("wallet_address").eq("user_id", userId).maybeSingle();
      if (walletError) return json({ error: "შენახული საფულის შემოწმება ვერ მოხერხდა." }, 500);
      if (!walletLink?.wallet_address) {
        return json({ error: "ჯერ დაადასტურე საფულის მფლობელობა AUREON ანგარიშში." }, 403);
      }
      const { data: activeRequest, error: activeRequestError } = await admin.from("aureon_withdrawal_requests")
        .select("id,request_type,credits_requested,fee_credits,credits_net,status,created_at")
        .eq("user_id", userId)
        .eq("request_type", requestType)
        .in("status", ["pending", "approved"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (activeRequestError) {
        console.error("active withdrawal lookup:", activeRequestError);
        return json({ error: "არსებული მოთხოვნის შემოწმება ვერ მოხერხდა. ახალი მოთხოვნა არ შექმნილა." }, 500);
      }
      if (activeRequest) {
        return json({ ok: false, existingRequest: activeRequest, error: "ამ ტიპის გატანის მოთხოვნა უკვე არსებობს და ჯერ დამუშავებული არ არის." }, 409);
      }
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
        message: "მოთხოვნა მიღებულია. თანხა ჯერ არ გადარიცხულა; მოთხოვნა საჭიროებს შემოწმებასა და ადმინისტრატორის დამტკიცებას.",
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
