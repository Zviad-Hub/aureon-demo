# AUREON AUC — Game Platform Integration and Wallet Binding Plan

Status date: 2026-12-14  
Branch: `token/auc-sepolia-foundation`  
Status: **INTEGRATION PLAN ONLY — NO LIVE GAME OR WALLET CODE CHANGED**

## 1. Objective

Prepare the fixed-supply AUC foundation so the existing AUREON game can later integrate without rewriting its current gameplay, authentication, UI or DEMO_AUC behavior. New games should reuse the same token, wallet identity and audited financial interfaces while keeping each game's rules, exposure and settlement evidence isolated.

This plan does not merge branches, alter GitHub Pages, change Supabase, connect a wallet, deploy contracts, or enable real-value play.

## 2. Integration principles

1. **Preserve the current game.** Keep current DEMO_AUC gameplay and its existing player experience unchanged until a separately reviewed integration release is approved.
2. **Separate identity from wallet ownership.** A player account ID is not proof that a user controls an EVM address. A successful wallet signature proves control of an address at a point in time; it does not by itself prove a game result or entitlement.
3. **Wallet-agnostic connection.** The integration should support standard EVM wallets through provider discovery / WalletConnect-compatible connectors, rather than hard-coding a single wallet brand.
4. **Bind the destination before accepting a round.** Each round snapshots the verified wallet address, chain ID and wallet-binding version. A later profile wallet change must not redirect an already accepted round or funded claim.
5. **One token, isolated game modules.** AUC is shared platform currency; game-specific round logic, paytables, exposure limits and settlement IDs remain separated by game ID and immutable rules version.
6. **No backend-only financial authority.** Supabase may coordinate sessions, display indexed data and submit transactions, but on-chain verified custody, round state and funded liabilities are the source of truth for AUC.
7. **No privileged routine withdrawal.** Once a valid player liability is funded, the bound player wallet claims it without founder or routine admin approval.

## 3. Wallet binding lifecycle

### A. Connect and prove control

- Frontend discovers an EVM provider or a supported wallet connector.
- Display the selected address and active chain clearly.
- Request a one-time server challenge containing a cryptographically random nonce, player account reference, intended action, chain ID, application domain, issued-at time and expiry.
- Wallet signs a human-readable structured message (prefer EIP-712 for typed domain separation; final format must be reviewed).
- Server verifies signature recovery, exact domain, chain, nonce, expiry and player session; then consumes the nonce exactly once.
- Where contract wallets are supported, verify signatures with ERC-1271; do not assume every wallet is an EOA.
- Persist the verified address as a wallet binding with a version number and verification timestamp. Never store private keys, seed phrases or wallet passwords.

### B. Change wallet

- A wallet change requires a fresh proof from the new wallet and an authenticated player session.
- A change applies only to future rounds and new entitlements.
- Existing open rounds and funded claims retain their original bound wallet.
- If a user loses access to the original wallet, there is no silent admin redirection. Any recovery policy requires a separate, carefully reviewed cryptographic and legal process; until then the original on-chain destination remains authoritative.

### C. Round snapshot

Before stake acceptance, the round record must bind:
- platform player reference (opaque, no email or personal data on-chain);
- game ID and immutable rules/paytable version;
- chain ID and AUC token contract;
- verified player wallet address and wallet-binding version;
- unique round/stake ID;
- stake amount, maximum player outflow and expiry/finality policy.

The round must reject a changed wallet, changed rules version, wrong token, wrong chain, stale authorization or duplicate round ID after it has been opened.

## 4. Reusable multi-game platform boundary

Use a shared platform layer and isolated game adapters:

### Shared AUC platform services
- AUC token address and chain configuration, versioned per network.
- Wallet connection and signature verification.
- Player ↔ verified wallet binding records.
- Stake custody and refund adapter (not yet implemented).
- Treasury Vault routing and segment budgets.
- Player Protection funded-liability ledger and bound-wallet claims.
- Event indexing, reconciliation and player transaction history.

### Per-game adapter
Each game integrates through a narrow, versioned interface and supplies:
- unique immutable `gameId`;
- immutable rules/paytable version hash;
- stake validation and maximum-outflow calculation;
- round-opening and stake-custody evidence;
- result proof / randomness verification reference;
- exact payable amount and source breakdown;
- void/refund/dispute outcome;
- settlement ID and audit events.

A game adapter must never choose an arbitrary payout wallet or write a Player Protection liability directly. It asks the shared settlement path to fund a claim using the verified round snapshot. New games receive distinct exposure caps and accounting namespaces; one game's losses, reserves or unresolved rounds must not silently consume another game's protected balance.

## 5. Frontend integration sequence

1. Add a network configuration layer with explicit Sepolia/test and future Mainnet separation. Never infer a network from a wallet's current chain without validating the configured chain ID and contract addresses.
2. Add a wallet connector behind a feature flag. Keep email/password account login separate from wallet connection.
3. Add a wallet-proof flow and display verified / unverified status.
4. Add read-only AUC balance and transaction-history views only after token address and chain are independently verified.
5. Add a test-only deposit/stake UI only after the custody contract and refund route pass tests.
6. Add a game adapter to the existing game while preserving DEMO_AUC as the default mode.
7. Add AUC mode as an explicitly separate test mode, with clear network/test-token disclosure.
8. Run regression tests for game spin logic, paylines, balances, account isolation, tab/session behavior, wallet mismatch, chain switching and failed/reverted transactions.
9. Only after separate review and approval, consider a production network release.

No wallet connector should request transaction approval merely to prove wallet ownership. Wallet-control proof must be a message signature; token transfers are separate, explicit actions with their own transaction preview.

## 6. API and data model boundaries

Suggested off-chain records (not yet implemented):

- `player_wallet_bindings`: player_ref, chain_id, wallet_address, binding_version, verified_at, status, signature_scheme.
- `wallet_challenges`: nonce_hash, player_ref, intended_action, domain, chain_id, expires_at, consumed_at.
- `game_registry`: game_id, adapter_address, rules_version, status, max_stake, max_outflow, chain_id.
- `game_round_index`: round_id, game_id, player_ref, wallet_snapshot, binding_version, rules_version, stake_tx, settlement_tx, indexed_state.

Database rows are indexes and workflow metadata, not substitutes for on-chain state. Do not store raw signature challenges longer than operationally needed; never store private key material. Use unique constraints for nonce consumption, binding versions and round IDs. All indexed records must be reconcilable from canonical on-chain events.

## 7. Multi-game accounting and failure isolation

- Each round reserves worst-case player outflow before stake acceptance.
- Each game has a distinct game ID and rules version.
- Exposure and finalized obligations are tracked per game and in aggregate.
- Shared Player Protection claims are keyed by globally unique claim IDs and preserve each player's bound wallet.
- A game pause stops new rounds for that game; it must not erase existing obligations or block already-funded claims.
- A failed game adapter cannot modify another game's state or reserve.
- Settlement retries use canonical chain state and unique IDs; a frontend timeout is not proof that a transaction failed.
- Jackpot and company allocations remain separate from player winnings and principal refunds.

## 8. Required integration tests

### Wallet and account
- EOA signature valid / invalid / wrong domain / wrong chain / expired / replayed nonce.
- ERC-1271 contract-wallet valid and invalid signatures.
- Wallet address casing/checksum normalization.
- Wallet disconnect, account switch and chain switch during a pending action.
- Player A cannot bind or use Player B's account session.
- Wallet change affects future rounds only; existing round and claim wallet snapshots remain unchanged.
- No transaction request occurs during message-signature-only verification.

### Game adapters
- Existing game regression suite passes unchanged before and after adapter integration.
- Two distinct games cannot reuse each other's round IDs or rules versions.
- Game A cannot spend Game B's exposure or obligations.
- Max-outflow reservation prevents overbooking under concurrent round opens.
- Duplicate, stale, disputed, void and non-finalized rounds cannot settle.
- Backend-reported wins without on-chain proof do not create liabilities.

### Network and transactions
- Wrong chain / wrong token / wrong contract address fail closed.
- User rejection and RPC failure leave balances and liabilities unchanged.
- Submitted transaction timeout is reconciled before retry.
- Exact token balance deltas and canonical events match the UI.
- Sepolia/test mode cannot silently point at Mainnet addresses, and vice versa.

## 9. Explicit blockers before merge into the live game

- [ ] Finalize and implement stake custody plus principal refund route.
- [ ] Select and implement randomness / result-finality proof.
- [ ] Freeze game math, paytable and maximum outflow for each game.
- [ ] Freeze fee and allocation arithmetic, including rounding.
- [ ] Implement atomic settlement funding and Player Protection claims.
- [ ] Freeze wallet-signature message/domain and wallet-change/recovery policy.
- [ ] Build and test shared wallet adapter without altering existing auth or DEMO_AUC.
- [ ] Complete existing-game regression and multi-game isolation tests.
- [ ] Verify Sepolia contract addresses and deployment configuration.
- [ ] Independent security review and explicit release approval.

## 10. Current status

This is an integration plan, not implementation. No wallet connector has been added, no player wallet has been bound to the AUC contracts, no token address exists, no contract is deployed, and no live game/Supabase/GitHub Pages code has been changed. The existing AUREON game must remain operational while the AUC foundation is completed and tested on a separate branch.
