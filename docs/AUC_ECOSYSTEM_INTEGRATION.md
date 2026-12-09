# AUC Integration Architecture

Status: **DESIGN ONLY**

## Asset namespaces
- `DEMO_AUC`: current game credits in Supabase. Existing tables and flows remain the source of truth for the demo.
- `AUC`: future ERC-20 token. Source of truth will be its canonical chain and contract address.
- Never add demo credits and on-chain token balances together into one spendable number.

## Current system boundaries
- Supabase Auth identifies the account.
- `demo_credit_accounts` and `demo_credit_ledger` hold current demo balances and history.
- The Sepolia deposit verifier credits demo units only. Sepolia test ETH and DEMO_AUC are not cash or real AUC.
- The future on-chain balance should be read from the selected chain/contract, not manually edited in Supabase.
- Supabase may store verified transaction references and cached read-only balance snapshots, clearly marked by chain and contract.

## Future integration flow
1. User connects a wallet and signs a domain-bound ownership challenge.
2. Backend verifies chain ID, canonical token contract and wallet signature.
3. Balance is read from the canonical ERC-20 contract.
4. AUREON services check eligibility and utility rules; they do not invent or mint balances.
5. Any on-chain transfer is signed by the user's wallet or a separately disclosed smart account.
6. Backend verifies transaction receipt and emits an idempotent ledger/reference record.
7. UI labels the asset, network, contract and whether it is demo or on-chain.

## Game integration boundary
The existing slot prototype remains DEMO_AUC-only. It must not accept real AUC as a wager or advertise cash winnings. Any future token utility inside games needs separate product, legal, fairness, custody and security reviews.

## Migration boundary
No automatic conversion from demo to token. If a migration is ever approved, publish the snapshot block/time, account eligibility, conversion formula (if any), exclusions, claim process, expiry and independent reconciliation before enabling it.
