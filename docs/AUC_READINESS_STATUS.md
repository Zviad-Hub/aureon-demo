# AUREON AUC — Readiness Status

Status: **SEPOLIA PREPARATION ONLY — NOT DEPLOYED, NOT AUDITED, NOT READY FOR REAL-VALUE USE**

Last verified: 15 December 2026. This document separates implemented foundations from features and decisions that are still open. A passing CI run is not an audit or deployment approval.

- [Cross-segment financial accounting model](./AUC_CROSS_SEGMENT_FINANCIAL_ACCOUNTING_MODEL.md) consolidates the four segment formulas, fixed-supply conservation, event ledger, no-double-counting transitions, reallocation invariants, pause/recovery behavior and reconciliation procedure. It is a design specification only; no new financial ledger or segment outflow has been implemented.
- [Supabase AUC financial ledger integration boundary](./AUC_SUPABASE_FINANCIAL_LEDGER_INTEGRATION.md) records a read-only snapshot of the existing DEMO_AUC database boundary and defines a separate future AUC event projection, idempotency, RLS/grant rules and chain reconciliation. No live database changes were made.
- [Smart-contract foundation review](./AUC_CONTRACT_FOUNDATION_REVIEW.md) records source-level configuration, governance, pause, locked-segment and test findings. F-01 segment identity/reciprocal wiring gate has since been implemented and CI-tested on commit 4dffe10; the review is not an independent audit.
- [Vault pause and recovery gate specification](./AUC_VAULT_RECOVERY_GATE_SPEC.md) defines founder-authorized, time-delayed recovery bound to incident evidence and solvency reconciliation; independent technical reviewers remain off-chain advisers, not signers. Design only; no recovery gate implemented.
- [Treasury ownership and governance decision](./AUC_SINGLE_WALLET_GOVERNANCE.md): the founder selected direct management through one founder-controlled wallet, without multisig or additional signers. The connected OKX address `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc` passed only a read-only Sepolia connection check and remains a candidate owner address until reconfirmed at deployment. The 100,000 AUC personal allocation recipient is a separate constructor argument and still requires explicit confirmation; no deployment is authorized.

- [Vault threat model and residual risks](./AUC_VAULT_THREAT_MODEL.md)
- [Game Treasury exposure accounting and reallocation gate](./AUC_GAME_TREASURY_EXPOSURE_ACCOUNTING.md) defines the exact solvency buckets, eligibility equation, atomic liability handoff and required tests; the current Game segment has zero eligible surplus and no outbound method.
- [Jackpot campaign accounting and reallocation gate](./AUC_JACKPOT_CAMPAIGN_ACCOUNTING_AND_REALLOCATION.md) defines per-campaign earmarks, unpaid-award reservations, the no-double-counting rule and the future eligible-surplus formula; the current Jackpot shell has no campaign ledger or payout, so eligible surplus remains zero.
- [Company Treasury accounting and withdrawal gates](./AUC_COMPANY_TREASURY_ACCOUNTING_AND_WITHDRAWAL_GATES.md) defines finalized inflows, expense/withdrawal reservations, 24-hour cycle requirements and future surplus eligibility; the current Company shell has no ledger or withdrawal path, so eligible surplus remains zero.
- [Player Protection liability accounting and solvency model](./AUC_PLAYER_PROTECTION_LIABILITY_ACCOUNTING.md) documents the target solvency model. The current Player Protection contract now records Vault-funded claims, tracks aggregate unpaid liability, checks backing and pays each frozen wallet once; the full per-player liability/buffer and reallocation model remains incomplete, so eligible surplus remains zero.
- OKX console reproducible dependency lockfile is now committed at `deployment-console/package-lock.json`; GitHub Actions generated it from the pinned manifest, then verified `npm ci`, console tests and production build in [lockfile workflow run #1](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49159822117).
- The OKX console dependency tree pins `@stablelib/ed25519@2.1.0` to address the reported signature-malleability advisory; [lockfile/security workflow run](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49160075983) verified `npm ci`, all 8 console tests, production build and an npm audit with **0 known advisories**.

- [Atomic Game Treasury → Vault → Player Protection funding interface](./AUC_ATOMIC_GAME_TO_PLAYER_PROTECTION_FUNDING.md) now has a partial contract implementation: `AureonTreasuryVault.fundPlayerSettlement` verifies a `RESULT_FINALIZED` round, moves the exact frozen payable from Game Treasury through the Vault into Player Protection, records a unique funded claim, and marks the source round funded atomically. The Player Protection contract can pay that claim once to its frozen wallet. This is a contract-level foundation only; production game settlement, deposit funding, withdrawal fee accounting, backend reconciliation and audit remain incomplete.
- [Automatic player withdrawal implementation plan](./AUC_AUTOMATIC_PLAYER_WITHDRAWAL_IMPLEMENTATION_PLAN.md) retains the no-founder-approval policy. A basic direct player claim and atomic finalized-game funding route now exist in contracts; production deposit integration, fee accounting, signer/relayer and backend reconciliation remain incomplete.
- [Automatic player withdrawal authorization policy](./AUC_PLAYER_CLAIM_AUTHORIZATION.md) records that ordinary finalized and funded player claims must not require founder OKX approval or routine admin approval. The bounded claim signer and payout contract remain design-only and are not implemented.

## Implemented and automatically verified

- The current 5×3 DEMO slot has a source-aligned exact finite-outcome RTP audit and regression checks. Server bounded randomness uses rejection sampling, and demo payout settlement uses integer hundredths to avoid binary-float rounding errors. The modeled unrounded demo RTP is approximately 80.7395%; this is **not** an approved AUC paytable, does not represent the separate 93% player-pool policy, and excludes treasure/jackpot paths. See [Game 001 demo manifest](./games/AUC-GAME-001-SLOT-DEMO.md) and [exact RTP audit](./games/AUC-GAME-001-SLOT-RTP-AUDIT.md).


- Fixed-supply ERC-20 source: 100,000,000 AUC, minted once; 100,000 AUC to the founder wallet and 99,900,000 AUC to the Vault.
- Token has no owner, mint, tax, pause or upgrade path.
- Four separate segment contracts: Game Treasury, Player Protection Reserve, Jackpot Treasury and Company Treasury.
- Current Vault releases only to its four fixed segment destinations; normal delay 48 hours, emergency delay 10 minutes, and existing emergency requests are restricted to Game Treasury and capped at 1,000,000 AUC per request. Founder-approved cross-segment reallocation (48 hours normally; 10 minutes emergency; 1,000,000 AUC emergency cap per request) is documented but NOT implemented. Outgoing reallocation from all four segments is currently disabled because none has the required audited eligibility accounting. Protected player liabilities/buffer and committed jackpot funds must never be reallocated. See [reallocation policy](./AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md).
- One-time segment budgets, pending reservation accounting, cancellation, execution and Vault pause.
- Reciprocal wiring: token binds the four segment addresses from the Vault; the Vault accepts only a token whose immutable `treasuryVault()` points back to itself; each segment validates its assigned Vault slot and matching token; Vault budget activation now independently checks all four segment identities and exact reciprocal Vault/token configuration before locking budgets (CI run #80).
- AUC transfers to a protected segment are rejected unless the Vault is the sender, preventing direct AUC transfers from bypassing the Vault's delay and segment budget.
- Two-step ownership transfer; renouncing ownership is disabled.
- Read-only Sepolia deployment verifier checks chain ID, bytecode, ownership, token supply/allocations, reciprocal wiring, segment budgets and initial clean baseline.
- Isolated OKX connection-only console. It requests only EVM Sepolia and does not sign or send transactions.

Latest verified contract-foundation CI: [Run #85](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49245224345) — completed successfully on 14 December 2026; the allowance-based transferFrom bypass regression test passed along with the full contract suite, verifier checks and OKX console build.
- The current Player Protection ABI intentionally exposes a restricted `claim(claimId)` function for the wallet frozen in a Vault-funded claim; it does not expose owner sweep or arbitrary recipient/amount controls.
- Contract compilation and the complete Hardhat test suite passed.
- Read-only verifier syntax and fail-closed checks passed.
- Isolated OKX connection-console production build completed and its artifact was uploaded.
- This CI run is not an independent security audit and does not test the actual OKX Social Login flow on the founder's device.

## Not implemented — intentionally disabled

- Basic on-chain Player Protection claim is implemented for Vault-funded finalized game claims; production withdrawal integration, signer/relayer policy, 1% fee accounting and backend reconciliation remain incomplete.
- Production game-round settlement, randomness/custody proof, wager acceptance and end-to-end payout execution in AUC.
- Jackpot campaign ledger, randomness verification, admin verification and award payout.
- Company Treasury revenue ledger, expense/withdrawal reservations and withdrawal logic.
- Global pause orchestration across game, settlement, claims, jackpot and backend signing; founder-authorized Vault recovery gate with evidence binding and timelock.
- Founder-controlled single-wallet custody is the selected initial owner model; its on-chain recovery implementation remains incomplete. The personal 100,000 AUC recipient address is still to be confirmed separately.
- Admin Financial Approval Center / Emergency Control Center with real transaction wiring.
- Any bridge between DEMO_AUC and AUC.
- Any Sepolia or Mainnet contract deployment.

Jackpot Treasury and Company Treasury remain locked-balance shells without campaign/revenue ledgers or outbound payout functions. Game Treasury and Player Protection have limited round-principal and funded-claim paths, but are not production-ready. Do not send unrelated ERC-20 tokens or native ETH to any segment; no general recovery function exists. The allowance-based transferFrom bypass regression test passed in CI #85.

## Open founder/business decisions — do not guess or hardcode

1. Exact one-time budget for each of the four segments. Automated fixture values are examples only.
2. Implement the founder-approved 7% company share on incoming funds and winnings, with the 93% player distribution cap; define the exact event bases, calculation order, rounding and immutable formula version in code and tests. The 1% jackpot contribution is carved from the company share and must be tracked separately.
3. Implement the separately approved 1% withdrawal fee as its own accounting category, distinct from the 7% company share; define the fee recipient/accounting destination and failed/returned-withdrawal treatment before enabling it.
4. Player Protection funding target derived from actual withdrawable liabilities plus a stress-tested buffer.
5. Detailed custody, key rotation and recovery controls for the isolated automatic player-claim signer; ordinary withdrawals must not require founder or routine admin approval.
6. Verifiable game/jackpot randomness provider, four-tier prize schedule, combination rules and game-math specification.
7. Operational pause authority and founder-authorized recovery procedures; proposed 24-hour recovery delay remains unapproved. Independent technical review is advisory and does not add wallet signers.
8. Reallocation eligibility accounting for Game exposure, Player Protection liabilities/buffer, Jackpot campaign earmarks and Company obligations; cross-segment reallocation implementation and independent review. The continuous 24-hour accounting cycle is approved; its UTC anchor, event cut-off and reconciliation implementation must be fixed and tested.

## Remaining technical gates before even a Sepolia deployment

- The OKX console lockfile is committed and reproducible; the latest dependency workflow reports zero known npm advisories. The actual OKX wallet connected read-only on Sepolia and returned the candidate founder address. Before deployment, reconnect and reconfirm the exact owner address and chain; separately confirm the personal allocation recipient; test reject, wrong account/network, disconnect and reconnect on the user's device.
- Reproduce the exact build from a frozen commit and independently review every deployment address and constructor argument.
- Complete additional invariant/fuzz testing and independent smart-contract review.
- Obtain explicit approval for each exact wallet transaction. No batch approval or automatic signing.

## Mainnet / real-value gates

Independent smart-contract audit, legal and regulatory review for Georgia and every target market, final token/game economics, operational monitoring, custody/recovery controls, public disclosures, and explicit founder go-live approval are mandatory. Sepolia testing does not authorize real deposits, withdrawals, cash-out or real-value wagering.
