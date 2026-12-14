# AUREON Smart-Contract Review — Foundation Stage

Status: **SOURCE REVIEW / DESIGN FINDINGS ONLY — NOT AN INDEPENDENT AUDIT**

Review target: `token/auc-sepolia-foundation`, source files and tests inspected 13 December 2026. No Solidity source, deployed contract, wallet, database or live game was modified by this review.

This is a practical engineering review of the current foundation, not a formal security audit. It does not establish that the contracts are safe for real funds.

## 1. Executive result

The current foundation has a deliberately narrow surface:
- fixed-supply ERC-20 with no owner, mint, tax, pause or upgrade path;
- a two-step-owner Vault with fixed recipient addresses, one-time segment budgets, delayed Vault-to-segment releases and aggregate/per-segment pending reservations;
- four segment shells with one-time token/Vault wiring and no outbound transfer function;
- no AUC game, player-claim, jackpot, company-withdrawal or cross-segment reallocation execution path.

This is a useful locked-funds foundation, but it is **not a usable treasury or payout system**. All segment outflows must remain disabled until their own accounting and release logic are implemented, tested and independently reviewed.

## 2. Findings and required treatment

### F-01 — Vault setup did not enforce segment identity or reciprocal wiring

<badge>Mitigated in source; CI verified</badge>

**Original severity: High deployment/configuration risk; no demonstrated unauthorized drain in the locked-shell design.**

The Vault constructor still performs the basic nonzero/code/uniqueness checks. The security gate is now enforced when the owner calls `configureSegmentBudgets`: before any budgets can be activated, the Vault queries all four fixed recipients and requires the expected segment slot, exact Vault address, exact configured AUC token, and both one-time configuration flags. Any missing, mismatched or non-responsive segment fails closed with `InvalidSegmentConfiguration`.

The segment contracts independently retain their own expected-slot and reciprocal-token/Vault checks. Tests now cover swapped segment registration, mismatched token wiring, and refusal to activate budgets until every segment is correctly configured. The deployment verifier already checks the same reciprocal links.

**Verification:** commit `4dffe10da64a84ee78898994ccbc512fed0186b8`; GitHub Actions run #80 completed successfully. The workflow compiled 21 Solidity files and passed all 32 Hardhat tests, the read-only verifier syntax/fail-closed checks, and the isolated OKX console tests/build. This is CI evidence for the branch commit, not an independent audit or deployed-bytecode verification.

**Remaining caution:** budgets must remain unconfigured until the deployment checklist confirms all four real segment addresses and reciprocal links. Re-run the read-only verifier against actual deployed bytecode after a future Sepolia deployment.

### F-02 — Vault owner can resume its pause without an on-chain recovery gate

**Severity: Medium governance/operations gap — unresolved in code.**

`resumeAfterReview()` is protected by `onlyOwner`, but the contract does not require a recorded incident ID, independent reviewer approval, reconciliation proof or separate recovery authorization. The name documents the intended process; it does not enforce that process.

A detailed [Vault pause and recovery gate specification](./AUC_VAULT_RECOVERY_GATE_SPEC.md) now defines incident/evidence/reconciliation hashes, a proposed 24-hour recovery delay, domain separation and required solvency checks. Independent technical reviewers may assess the evidence off-chain, but they do not receive owner or signer privileges. The founder's single OKX wallet remains the only wallet that can authorize an on-chain recovery action. This is design documentation only; the current immediate owner-only resume function remains unchanged.

**Required before real-value use:** implement and test a founder-authorized, time-delayed recovery gate that binds the exact incident and reconciliation evidence. Independent reviewers provide off-chain findings only; they do not co-sign or control the contracts. Do not describe the current function as enforcing a completed review.

### F-03 — Single-owner custody concentrates control and key risk

**Severity: High custody/availability risk before mainnet — single-wallet model confirmed by founder.**

The Vault and segment shells use `Ownable2Step`. This prevents accidental one-step ownership transfer and disables ownership renunciation, but it remains a single-owner control model. The founder has selected direct management through one founder-controlled wallet, with no multisig or additional signer wallets in the initial owner model. The connected address is only a read-only candidate until reconfirmed at deployment; the personal 100,000 AUC recipient remains a separate unconfirmed constructor choice.

This decision is simpler operationally but concentrates custody and availability risk in one wallet/account. The [single-founder Treasury ownership decision](./AUC_SINGLE_WALLET_GOVERNANCE.md) records the founder's choice and required operational safeguards.

**Required before real-value use:** strengthen OKX account security, test ownership handover/recovery on Sepolia, retain delays and strict contract limits, and obtain independent review. The founder must personally approve each exact wallet transaction.

### F-04 — Emergency mode currently means faster Vault funding to Game only

**Severity: Medium product/policy mismatch; safely restricted today.**

The current Vault permits an emergency request only for the Game Treasury, with a 10-minute delay and a maximum of 1,000,000 AUC per request. It does not implement the founder-approved cross-segment emergency reallocation policy. No segment can return funds to the Vault, and no segment-to-segment reallocation exists.

**Required before enabling reallocation:** implement source-side eligibility accounting, reservations, destination capacity, atomic source -> Vault -> destination movement and the complete 48-hour/10-minute request lifecycle. Emergency timing must never bypass solvency, liabilities, buffers, earmarks, reservations, pause or destination capacity. Keep all cross-segment reallocation disabled until independent review.

### F-05 — Segment contracts are intentionally non-functional locked-balance shells

**Severity: Informational / release blocker by design.**

The four segment contracts inherit `AureonSegmentBase`, which has no outbound token transfer and whose `releaseDisabled()` always reverts. There is no implemented:
- Game round exposure, settlement or payout handoff;
- Player Protection liability ledger, claim reservation, signer or payout;
- Jackpot campaign earmark, result proof, award approval or payout;
- Company inflow/expense/withdrawal ledger;
- global pause controller.

This is currently a protective limitation. Do not add a generic owner sweep or unrestricted transfer function to make the funds "usable". Each segment needs narrowly scoped, formula-enforced release functions.

### F-06 — Accidental non-AUC assets sent to segment shells can be unrecoverable

**Severity: Medium operational risk.**

The segment shells have no native-ETH or arbitrary ERC-20 recovery method. This reduces attack surface but means accidental transfers of gas assets or unrelated tokens may be permanently stuck.

**Required operational control:** use deployment and funding checklists that send only the exact AUC amount to the exact verified contract address. Keep native ETH in dedicated gas wallets. Any future recovery function would need a narrowly scoped, reviewed policy and must never allow recovery of protected AUC liabilities.

### F-07 — No code-enforced system-wide pause exists

**Severity: High launch-readiness gap; already documented.**

The Vault pause blocks Vault requests and executions only. It does not pause a future game contract, player claim signer, jackpot workflow, company withdrawal flow or backend signer. The current demo game is separate and remains DEMO_AUC-only.

**Required before real AUC activity:** implement independently observable pause domains and tested backend/contract enforcement. A UI flag or Vault pause must never be represented as a global pause.

## 3. Positive controls observed

- AUC supply is fixed at 100,000,000 tokens (18 decimals), minted once in the constructor.
- Founder and Vault allocations are explicit constants: 100,000 and 99,900,000 AUC.
- Token constructor rejects zero/same addresses, an EOA Vault, missing Vault recipient getter, duplicate segment recipients and invalid recipient addresses.
- Token blocks direct transfers to registered segment recipients unless the Vault is the sender, including the ordinary ERC-20 `transferFrom` path through the overridden `_update`.
- Vault has fixed segment recipients, one-time token binding, one-time budgets, aggregate and per-segment pending reservations, exact delays, cancellation and SafeERC20 transfer.
- Vault execution is non-reentrant and state updates revert atomically if token transfer fails.
- Segment token/Vault configuration is one-time and reciprocal checks are performed from the segment side.
- Segment shells expose no owner withdrawal/sweep path.
- Two-step ownership transfer is used and renunciation is disabled.
- The tests include fixed supply/allocation, bad addresses, direct-transfer restrictions, Vault budgets, reservation/cancellation/pause behavior and a deterministic mixed-operation accounting invariant sequence.

These controls reduce risk but do not replace a complete audit or missing business logic.

## 4. Additional test requirements before implementation is accepted

### Deployment and wiring
- reject each wrong segment type in each Vault slot;
- reject segments that have not configured the exact Vault;
- reject segments configured to a different token;
- reject budget activation until all four reciprocal links are valid;
- verify exact deployed runtime code and immutable/configuration state;
- test two-step owner handover and unauthorized pending-owner actions.

### Vault accounting and governance
- test request creation at exact budget/balance boundaries and one base unit above;
- test cancellation and execution under pause, including repeated calls;
- test token transfer revert and confirm all request/budget/reservation state rolls back;
- test owner change while requests are pending and document who may cancel/execute;
- test pause and resume authorization under the final governance model;
- test normal/emergency delays at exact timestamp boundaries;
- ensure emergency amount cap is per request and cannot bypass source eligibility in any future reallocation design.

### Token and segment behavior
- test all transfer entry points to protected segment recipients, including `transfer`, `transferFrom`, and safe transfers;
- test transfers to non-segment recipients remain standard ERC-20 behavior;
- test that no segment can transfer AUC without its narrowly scoped future release path;
- test that protected player liabilities cannot be swept or reallocated;
- test that all accounting state transitions and token movements are atomic.

### System integration
- fuzz all four eligibility formulas and cross-segment capacity/reservation invariants;
- simulate RPC timeout, chain reorg, duplicate event, delayed receipt and transaction replacement;
- prove idempotent claim/payout execution and no double payment;
- verify pause domains do not falsely report unrelated domains as paused;
- independently review randomness, game math, claim signer custody and backend authorization.

## 5. Recommended engineering sequence

1. Address F-01 in the deployment/configuration layer before any segment funding.
2. Implement and test the founder-only pause/resume governance and evidence-bound recovery process; preserve the single-OKX-owner decision documented in F-03.
3. Keep current segment shells locked while implementing and testing each segment ledger in isolation.
4. Implement a read-only chain indexer and financial reconciliation before any payout signer.
5. Implement cross-segment reallocation only after all four segment eligibility formulas are live on-chain.
6. Add global pause orchestration and incident recovery controls.
7. Run full unit, integration, invariant, fuzz and adversarial tests.
8. Obtain an independent smart-contract audit and remediate all findings.
9. Only then prepare a separately approved Sepolia deployment. Mainnet remains a later, distinct decision.

## 6. Scope and limitations

This review inspected the Solidity source and selected Hardhat tests on the working branch. The F-01 mitigation was compiled and tested by GitHub Actions run #80 on commit `4dffe10da64a84ee78898994ccbc512fed0186b8`; no AUC contracts are deployed, so deployed-bytecode verification remains outstanding. No formal verification, new fuzz campaign, OKX signing test on the user's device, or independent audit has been performed.

The F-01 mitigation is a narrow setup gate only. It does not implement segment payout/accounting logic, cross-segment reallocation, single-wallet governance or global pause.
