# AUREON — Discover the Unknown

A mobile-first, browser-playable fantasy slot-style prototype.

## Run
Open [index.html](./index.html) in a browser, or enable GitHub Pages:
1. Open **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose **main** and **/(root)**, then Save.

A GitHub Actions workflow is included to publish the site through GitHub Pages.

## Prototype features
- Responsive 5×3 symbol grid
- Three visual worlds
- Virtual-credit balance and stake selector
- Simple horizontal symbol-match rewards
- Discovery progress and a three-chest bonus choice
- Georgian / English interface
- Rules and explicit demo disclosure

## Important scope
This is an entertainment prototype using virtual credits only. It has no deposits, payments, cash-out, real-money wagering, player accounts, or certified RTP. Its random outcomes and rewards are illustrative and are not a certified gambling game. Do not connect real-money functionality or market it as a regulated game without legal review, approved licensing, independent RNG/RTP testing, and required certification.

## Next development milestones
1. Playtest the mobile interface and refine animation / sound.
2. Separate game math from presentation and add reproducible test cases.
3. Add formal paytable, probability model, and independent math verification.
4. Review Georgian and target-market legal requirements before any commercial integration.

## AUREON / AUC token foundation
The token preparation work is being developed on the separate branch `token/auc-sepolia-foundation`:
- [Consolidated AUC readiness status and remaining gates](./docs/AUC_READINESS_STATUS.md)
- [AUC Vault threat model and residual risks](./docs/AUC_VAULT_THREAT_MODEL.md)
- [Founder decisions and open items](./docs/AUC_FOUNDER_DECISIONS.md)
- [Token technical specification](./docs/AUC_TOKEN_SPEC.md)
- [Tokenomics](./docs/AUC_TOKENOMICS.md)
- [Financial Approval / Emergency Control Center](./docs/AUC_ADMIN_APPROVAL_FLOW.md)
- [Emergency pause and recovery matrix](./docs/AUC_EMERGENCY_PAUSE_RECOVERY_MATRIX.md)
- [Ecosystem integration design](./docs/AUC_ECOSYSTEM_INTEGRATION.md)
- [Security and launch checklist](./docs/AUC_SECURITY_AND_LAUNCH_CHECKLIST.md)
- [Sepolia deployment runbook — wallet-safe sequence](./docs/AUC_SEPOLIA_DEPLOYMENT_RUNBOOK.md)
- [Read-only Sepolia deployment verifier](./scripts/verify-sepolia.js)
- [OKX wallet deployment console integration plan](./docs/AUC_OKX_WALLET_DEPLOYMENT_CONSOLE.md)
- [OKX connection-only deployment console source](./deployment-console/README.md)
- [Cross-segment financial accounting, reconciliation and conservation model](./docs/AUC_CROSS_SEGMENT_FINANCIAL_ACCOUNTING_MODEL.md)
- [Supabase AUC financial ledger integration boundary](./docs/AUC_SUPABASE_FINANCIAL_LEDGER_INTEGRATION.md)
- [Smart-contract foundation review and findings](./docs/AUC_CONTRACT_FOUNDATION_REVIEW.md)
- [Vault pause and recovery gate specification](./docs/AUC_VAULT_RECOVERY_GATE_SPEC.md)
- [Single-wallet Treasury ownership decision](./docs/AUC_SINGLE_WALLET_GOVERNANCE.md)
- [Founder-controlled Treasury reallocation policy (48-hour / 10-minute Emergency)](./docs/AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md)
- [Atomic Game Treasury → Vault → Player Protection funding interface](./docs/AUC_ATOMIC_GAME_TO_PLAYER_PROTECTION_FUNDING.md)
- [Automatic player withdrawal implementation plan](./docs/AUC_AUTOMATIC_PLAYER_WITHDRAWAL_IMPLEMENTATION_PLAN.md)
- [Player Protection claim authorization threat model](./docs/AUC_PLAYER_CLAIM_AUTHORIZATION.md)
- [Player liability state machine and reconciliation specification](./docs/AUC_PLAYER_LIABILITY_STATE_MACHINE.md)
- [Player Protection liability accounting and solvency model](./docs/AUC_PLAYER_PROTECTION_LIABILITY_ACCOUNTING.md)
- [Game Treasury settlement and liquidity gate](./docs/AUC_GAME_TREASURY_SETTLEMENT.md)
- [Game round exposure state machine](./docs/AUC_GAME_ROUND_EXPOSURE_STATE_MACHINE.md)
- [Game Treasury exposure accounting and reallocation gate](./docs/AUC_GAME_TREASURY_EXPOSURE_ACCOUNTING.md)
- [Jackpot Treasury funding and verification rules](./docs/AUC_JACKPOT_TREASURY_RULES.md)
- [Jackpot campaign and award state machine](./docs/AUC_JACKPOT_CAMPAIGN_STATE_MACHINE.md)
- [Jackpot campaign funding, liability accounting and reallocation gate](./docs/AUC_JACKPOT_CAMPAIGN_ACCOUNTING_AND_REALLOCATION.md)
- [Company Treasury governance boundaries](./docs/AUC_COMPANY_TREASURY_GOVERNANCE.md)
- [Company Treasury accounting, obligations and withdrawal gates](./docs/AUC_COMPANY_TREASURY_ACCOUNTING_AND_WITHDRAWAL_GATES.md)
- [Game accounting formula and reconciliation specification](./docs/AUC_GAME_ACCOUNTING_SPEC.md)
- [Fixed-supply AUREON token](./contracts/AureonToken.sol)
- [Timelocked Treasury Vault](./contracts/AureonTreasuryVault.sol)

**Important:** `DEMO_AUC` remains the existing non-redeemable demo balance. The AUC contracts on the preparation branch are source-only and not deployed or audited. The latest verified CI run [#85](https://github.com/Zviad-Hub/aureon-demo/actions/runs/49245224345) completed successfully: contract compilation and tests passed, the read-only deployment verifier syntax and fail-closed checks passed, and the isolated OKX connection console built successfully. This is not an independent security audit. No Sepolia or Mainnet deployment, player AUC payout, or real-value use is enabled or authorized.
