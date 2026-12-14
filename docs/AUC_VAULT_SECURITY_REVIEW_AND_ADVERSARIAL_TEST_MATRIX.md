# AUREON Treasury Vault — Security Review and Adversarial Test Matrix

Status: **SOURCE REVIEW / TEST PLAN — NOT AN INDEPENDENT AUDIT**

Scope reviewed: `AureonTreasuryVault.sol`, `AureonToken.sol`, `AureonSegmentBase.sol`, and the four fixed segment shells on branch `token/auc-sepolia-foundation`.

This is an engineering review aid, not a formal audit, exploit certification, or deployment approval.

## 1. Trust boundaries and authority

| Component / actor | Permitted authority in the current foundation | Explicitly not permitted |
|---|---|---|
| Founder / Vault owner | One-time token wiring; one-time segment budgets; request a fixed-segment allocation; cancel own pending request; pause/resume Vault; two-step ownership transfer | Mint AUC; change token's fixed segment recipients; transfer directly to arbitrary recipient; bypass request delay; spend a segment's balance; execute a player claim |
| Any caller | Execute an already matured, uncancelled Vault request to its fixed recipient | Choose recipient, token, amount or segment at execution time |
| AUC token | Fixed initial mint; standard ERC-20 transfers except protected segment ingress rule | Owner mint, tax, pause, upgrade or arbitrary rescue |
| Segment shells | Verify one-time token/Vault binding; expose balance | Release, refund, settle a game, pay a player, or withdraw company/jackpot funds |
| Player / game backend | No real AUC stake or claim path exists in this foundation | Treat UI/backend state as custody, randomness proof or payout authority |

The owner is a powerful trusted actor over reserve allocation. The current design is not a trustless treasury. The time lock and fixed destinations constrain that authority but do not remove it.

## 2. Source-level observations

### Positive controls observed

- Vault constructor rejects zero, non-contract and duplicate segment recipients.
- Token constructor requires a deployed Vault contract and reads four nonzero, distinct, deployed segment recipients.
- Token has no owner or mint function; initial supply is minted once in the constructor.
- Token blocks direct transfers into protected segment recipients unless the sender is the fixed Vault.
- Vault token wiring is one-time and checks the token's `treasuryVault()` points back to this Vault.
- Segment wiring is one-time and cross-checks the Vault's fixed slot and token configuration.
- Vault budget setup checks all four segment identities and reciprocal wiring before recording budgets.
- Pending requests reserve both global Vault balance and per-segment budget.
- Request execution marks the request final and releases reservations before the token transfer; a failed transfer reverts the whole EVM transaction.
- Execution is permissionless after the delay but destination and amount are read from stored request state.
- Vault execution uses `nonReentrant`; irreversible ownership renunciation is disabled.

### Important limitations / review notes

1. **Owner remains a central trust point.** The owner selects initial segment budgets and can request future allocations within those budgets. The 48-hour normal delay and emergency route do not replace independent operational controls.
2. **Emergency allocation is not a player emergency withdrawal.** It only shortens the Vault-to-GAME allocation delay to 10 minutes, only for GAME, and only up to 1,000,000 AUC per request. It does not transfer funds from GAME to a player.
3. **Vault pause is local.** It blocks new Vault requests and executions. It does not pause the token, segment contracts, game round opening, randomness requests or player claims. Those systems need independent pause and recovery rules before integration.
4. **Segment shells are intentionally nonfunctional.** Funds sent to them are locked until separately reviewed release/claim code exists. A successful Vault transfer is not evidence of a usable game or player payout system.
5. **No player stake ingress exists.** The current Vault release route is owner-only and timelocked. It is not a player deposit path and must not be reused as one.
6. **Budget immutability is strict.** Budgets are configured once. This prevents silent budget edits but also means an incorrect initial split cannot be corrected through the current contract interface.
7. **Deployment identity still matters.** The one-time token wiring interface checks are not a substitute for independently verifying the exact source, compiler settings, runtime bytecode and constructor arguments of the deployed token and all segment contracts.
8. **No formal audit or deployed-chain test has been evidenced.** Repository tests cannot prove the behavior of a deployed address or external wallet environment.

## 3. Required adversarial tests before any Sepolia deployment candidate is accepted

### Constructor and wiring
- Zero owner; zero segment; EOA segment; duplicate segment addresses.
- Wrong Vault address in token constructor; Vault with missing or reverting `segmentRecipient`.
- Zero, EOA, wrong-token, wrong-Vault and spoof-interface token candidates.
- Attempt every one-time configuration twice.
- Configure token before Vault; Vault before token; wrong segment slot; wrong reciprocal binding.
- Budget configuration before token; before any segment wiring; with any segment identity mismatch.
- Budget sum equal to balance; one base unit above balance; integer overflow boundary.

### Request accounting and budget isolation
- Zero amount; exact remaining segment budget; one unit above remaining budget.
- Multiple pending requests that individually fit but collectively exceed segment budget.
- Multiple segments whose aggregate requests exceed Vault balance.
- Cancel one request and verify only its exact global and segment reservations are released.
- Cancel twice; cancel unknown ID; cancel executed ID.
- Execute before delay; at exact delay boundary; after delay; execute twice; execute cancelled request.
- Emergency request for every non-GAME segment; GAME amount at cap; one unit above cap.
- Emergency and normal requests competing for the same GAME budget.
- Pause before request; pause after request; execute while paused; resume and execute after delay.
- Token transfer revert at execution and verify request flags, pending counters and released counters all roll back.
- Fuzz sequences of request/cancel/execute across all four segments and assert:
  - `pendingReserved == sum(amount of all live requests)`;
  - `segmentPending[s] == sum(live request amounts for s)`;
  - `segmentReleased[s] + segmentPending[s] <= segmentBudget[s]`;
  - `pendingReserved <= token.balanceOf(vault)`;
  - no request can execute more than once.

### Token transfer restrictions
- Direct `transfer` and `transferFrom` into each protected segment revert for an ordinary wallet.
- Vault transfer into each fixed segment succeeds.
- Transfer to an unrelated wallet succeeds.
- Verify all four protected recipients, not only GAME.
- Verify no alternate ERC-20 entry point bypasses the overridden transfer update hook.

### Ownership and operational behavior
- Only owner can configure, request, cancel, pause, resume and initiate ownership transfer.
- Non-owner cannot use any owner-only function.
- Pending requests remain valid after an ownership transfer unless explicitly cancelled by the new owner; verify this behavior and document operator runbook.
- Ownership acceptance is two-step; renunciation remains disabled.
- Permissionless executor cannot redirect or change amount.
- Confirm the event stream is sufficient to reconstruct every request and terminal state.

## 4. Integration gates that remain closed

Do not connect this Vault to production game or player flows until all of the following exist and pass their own independent tests:

- Atomic player stake ingress with principal/refund accounting and transient Vault balance isolation.
- Game Treasury round authorization, exposure reservation and stake-custody confirmation.
- Verifiable randomness consumer, anti-reroll policy and canonical finality/reorg handling.
- Frozen immutable game/paytable version and exact maximum-outflow proof.
- Atomic Game Treasury → Vault → Player Protection funding with exact amount and rollback guarantees.
- Player Protection funded-liability ledger and player-initiated claim contract.
- Automatic claim authorization signer with strict liability bounds and no Treasury-owner authority.
- Explicit pause coordination, incident response, dispute and recovery procedures.
- Exact allocation/fee arithmetic and approved segment budgets.
- Independent audit of the integrated source commit and deployed bytecode.

## 5. Acceptance evidence

Before deployment, attach:
- exact commit SHA and compiler/optimizer configuration;
- complete passing test output, including fuzz/invariant run counts and seeds;
- deployment simulation output and constructor arguments;
- verified runtime bytecode/source match for every address;
- independent security review findings and remediation evidence;
- a signed-off operational runbook for owner key protection, pause, timelocks, incident response and recovery.

No test plan in this document authorizes a deployment, wallet signature, token transfer, Vault budget configuration or live wagering.
