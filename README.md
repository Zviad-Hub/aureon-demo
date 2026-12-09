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


## AUREON / AUC token foundation (draft)
The repository now includes a zero-budget preparation layer for a future AUC token:
- [Technical specification](./docs/AUC_TOKEN_SPEC.md)
- [Tokenomics working draft](./docs/AUC_TOKENOMICS.md)
- [Ecosystem integration design](./docs/AUC_ECOSYSTEM_INTEGRATION.md)
- [Security and launch checklist](./docs/AUC_SECURITY_AND_LAUNCH_CHECKLIST.md)
- [ERC-20 contract template](./contracts/AureonCoin.sol) — not deployed or audited
- [Asset registry migration](./supabase/migrations/20261209_aureon_asset_registry.sql) — must be reviewed and run manually in Supabase

**Important:** `DEMO_AUC` remains the existing non-redeemable demo balance. The future `AUC` token is only a design record; no real token or contract has been deployed. The draft tokenomics figures are proposals, not approved allocations.
