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
