# AUC Tokenomics — Working Draft

Status: **PROPOSAL ONLY — supply figures are the current working model; allocations remain unapproved**

## Purpose
AUC is intended to support useful activity across the AUREON ecosystem, rather than exist only as a game score. Candidate utility areas:
- access to eligible AUREON digital services and features;
- optional in-platform payments where lawful and technically appropriate;
- rewards for defined ecosystem contributions, under transparent rules;
- community participation and governance only if a safe governance model is later adopted;
- integrations with future AUREON products.

No utility, return, price, liquidity or exchange listing is guaranteed.

## Supply model — current working figures
| Metric | Amount | Status |
|---|---:|---|
| Maximum supply (hard cap) | **100,000,000 AUC** | Working figure |
| Initial supply at deployment | **100,000 AUC** | Working figure |
| Potential future issuance under governance | **99,900,000 AUC** | Not created at deployment |

The 100,000,000 AUC maximum is a hard ceiling enforced by the smart contract. The initial 100,000 AUC is intended for a dedicated AUC treasury multisig. The remaining 99,900,000 AUC is not pre-minted; any future issuance must be approved through the documented multisig governance process and remain within the hard cap.

The production AUC treasury is not yet configured. Do not automatically reuse the existing Sepolia demo treasury wallet for a production token.

## Illustrative allocation framework (not approved)
The following is a planning framework for how the maximum supply could eventually be budgeted. It is not a promise, not an immediate mint, and not a final allocation. Tokens may remain unissued until a published program and governance approval exist.

| Allocation bucket | Draft share | Maximum budget | Guardrail |
|---|---:|---:|---|
| Ecosystem development and user utility | 35% | 35,000,000 AUC | Released against published programs and budgets |
| Community growth and rewards | 20% | 20,000,000 AUC | Transparent eligibility; anti-sybil controls |
| Treasury / long-term operations | 15% | 15,000,000 AUC | Multi-signature custody and public reporting |
| Liquidity provisioning | 10% | 10,000,000 AUC | Only after legal, market and risk review |
| Core contributors | 10% | 10,000,000 AUC | Long vesting and cliff; no immediate unlock |
| Partnerships and integrations | 5% | 5,000,000 AUC | Milestone-based agreements |
| Contingency reserve | 5% | 5,000,000 AUC | Multi-signature approval and public disclosure |
| **Total** | **100%** | **100,000,000 AUC** | Draft only; no allocation is final |

These percentages are only a proposed budgeting framework. They must not be encoded as irrevocable wallet allocations or presented as final until separately approved.

## Treasury and release controls
- Use a dedicated AUC treasury secured by a multisig; publish its address only after setup and verification.
- Keep treasury custody separate from the existing DEMO_AUC ledger and Sepolia demo wallet.
- Publish a release budget and schedule before each issuance.
- Record every mint, transfer, vesting release and treasury expenditure transparently.
- Do not send the full future allocation to contributors, partners, liquidity venues or players at launch.
- Do not use player deposits or withdrawal liabilities as a substitute for treasury reserves.

## Suggested vesting principles
- Team/contributor allocation: proposed 12-month cliff followed by 36-month linear vesting.
- Treasury and ecosystem allocation: released only under published budgets/milestones.
- Community rewards: capped programs, published eligibility and claim windows.
- No undisclosed insider allocation or retroactive discretionary minting.

## Required economic model before launch
1. Define each utility and why users need AUC.
2. Estimate realistic user activity and token velocity.
3. Set fees, sinks and rewards without promising profit.
4. Model circulating supply, unlocks, treasury runway and future issuance.
5. Stress-test low adoption, high volatility and liquidity loss.
6. Publish allocation wallet addresses and vesting contracts after review.
7. Complete jurisdiction-specific legal and regulatory review, especially before any gaming, deposits, rewards or cash-out functionality involving a real token.

## Decisions still open
Final allocation percentages, vesting details, utility priority, fee policy, governance threshold/timelock, chain, treasury multisig, market/liquidity policy and launch date. The illustrative percentages above remain unapproved.
