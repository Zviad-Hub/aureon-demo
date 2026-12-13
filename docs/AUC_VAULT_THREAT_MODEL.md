# AUREON AUC Vault — Threat Model (Sepolia Foundation)

Status: design/security review aid only. This is not an audit, not a deployment approval and not a guarantee of safety.

## Scope

This review covers the current fixed-supply AUC token, the Treasury Vault and the four locked segment shells on branch `token/auc-sepolia-foundation`. It does not cover the live DEMO game, a real-money game, backend services, player claims, jackpot randomness or future payout code.

## Assets to protect

- Fixed AUC supply and the founder/Vault initial allocations.
- The Vault's remaining reserve and each segment's separately assigned budget.
- Correct mapping between the Vault, token and each of the four segment contracts.
- The integrity of delayed release requests and their accounting.
- The founder's wallet and transaction approval process.

## Trust boundaries and privileged actors

- The founder/owner is currently a single EOA. It can request and cancel Vault releases, configure the token and one-time segment budgets, pause/resume the Vault, and transfer ownership using Ownable2Step.
- The token has no owner and no mint, burn, pause, tax or upgrade function.
- Anyone may execute a matured, uncancelled Vault request. The recipient and amount are fixed when the owner creates the request.
- The four segment shells cannot transfer funds out. Their owner can complete one-time token/Vault wiring and transfer segment ownership, but no payout/recovery method exists.
- The OKX console is currently connection-only; it must not be treated as a transaction-signing or deployment system.

## Implemented controls

1. **Fixed supply:** 100,000,000 AUC is minted once. Constructor allocations are 100,000 AUC to the founder wallet and 99,900,000 AUC to the Vault.
2. **Vault identity:** token constructor requires contract bytecode and reads four distinct nonzero contract recipients from the Vault interface. The token records those four segment addresses.
3. **No direct segment funding:** token rejects transfers to a registered segment unless the sender is the Vault. This applies to ordinary `transfer` and allowance-based `transferFrom`.
4. **Reciprocal binding:** Vault accepts only a token whose immutable `treasuryVault()` points to that exact Vault. Each segment checks its expected Vault recipient slot and requires the Vault's configured token to match its own token.
5. **Fixed destinations:** Vault requests can only target its four constructor-defined recipients.
6. **Timelock:** normal releases wait 48 hours. Emergency releases wait 10 minutes, are restricted to Game Treasury and are capped at 1,000,000 AUC per request.
7. **Segment budgets:** one-time budgets are set only after token configuration and cannot exceed the Vault's token balance. Released and pending commitments count against the relevant segment's budget.
8. **Aggregate reservations:** pending requests reserve Vault balance so parallel requests cannot overbook it.
9. **Cancellation and pause:** owner can cancel an unexecuted request, including after maturity and while paused. Pause blocks new requests and execution; it does not disable cancellation.
10. **No renunciation:** Vault and segment ownership cannot be irreversibly renounced. Vault ownership transfer uses two-step acceptance.

## Important residual risks

- **Owner key compromise:** an attacker controlling the owner EOA can create release requests, cancel legitimate requests, configure one-time budgets if not yet configured, pause/resume the Vault, and initiate ownership transfer. The timelock provides a review window for normal releases but is not a substitute for multisig, monitoring or key recovery.
- **Emergency authority:** current code allows the owner to request up to 1,000,000 AUC per emergency request for Game Treasury with a 10-minute delay, within its remaining Game budget. Repeated emergency requests are possible subject to the budget and available balance. The founder has also approved a future cross-segment reallocation path with the same 10-minute emergency delay and 1,000,000 AUC per-request cap (48 hours normally). That path is NOT implemented. It must never touch confirmed player liabilities/buffer or committed jackpot funds, and must fail closed until Game exposure and segment-specific commitments can be verified. See [reallocation policy](./AUC_FOUNDER_TREASURY_REALLOCATION_POLICY.md). This is not a global system pause.
- **Malicious or incorrect constructor addresses:** code-length and interface checks cannot prove that the supplied Vault or segment bytecode is the intended reviewed implementation. Independently verify every deployed address, runtime bytecode and wiring before token deployment or funding.
- **Unallocated Vault reserve:** budget amounts are one-time. Any unallocated remainder is intentionally locked by the current Vault interface and has no release path.
- **Segment balances are locked:** the current segment shells have no withdrawal, claim, rescue or recovery function. Do not fund them until their own release logic is implemented, tested and audited.
- **Non-AUC assets:** the AUC token guard does not protect against other ERC-20 tokens or native ETH being sent to segment contracts. They may be unrecoverable.
- **No downstream safety yet:** player-liability accounting, game exposure reservations, jackpot proof verification, company withdrawals, global pause orchestration and backend signer custody are not implemented. Segment balances must not be treated as spendable.
- **No independent audit:** automated compilation and tests do not establish economic correctness, absence of all vulnerabilities, or production readiness.
- **No production authorization:** Sepolia testnet use does not authorize mainnet deployment, real deposits, cash-outs or real-value wagering.

## Required operational controls before deployment

- Freeze the exact source commit and reproduce its build.
- Verify chain ID 11155111, contract addresses, runtime bytecode, constructor arguments, owner, token/Vault reciprocal binding, all four segment slots, budgets, balances and pending request state with an independent read-only verifier.
- Confirm the founder controls the expected OKX address on Sepolia through a harmless connection-only test. Never ask for a seed phrase or private key.
- Monitor all Vault request, cancellation, execution, pause and ownership events; alert during each normal timelock window.
- Review owner key security and recovery before funding. Do not assume a single EOA is equivalent to multisig.
- Do not fund segments or enable any payout path until that segment's own accounting, authorization, pause, replay protection and recovery behavior has passed dedicated tests and independent review.
- Obtain explicit founder approval for each actual wallet transaction. No automatic signing or batch transaction approval.

## Test coverage to retain

- Wrong token/Vault/segment wiring and duplicate/EOA recipients.
- Direct `transfer` and `transferFrom` attempts to every protected segment.
- Cross-segment budget isolation, aggregate pending reservations, cancellation and execution.
- Normal and emergency delays, emergency destination/amount restrictions, pause behavior and two-step ownership.
- Fuzz/invariant tests for `pendingReserved`, `segmentPending`, `segmentReleased`, segment budgets and Vault token balance across arbitrary request/cancel/execute sequences.
- Before enabling founder reallocation: prove source surplus is calculated by each segment's own liability/earmark/exposure ledger; pending reallocation cannot overbook that surplus; Player Protection liabilities/buffer and Jackpot commitments are excluded; the 48-hour normal delay, 10-minute Emergency delay and 1,000,000 AUC per-request Emergency cap are enforced; and failed source-return/destination-transfer operations roll back atomically.
- Current segment shells expose no eligible surplus accounting and no outbound function; therefore reallocation out of every segment must remain unavailable until the relevant audited accounting exists.
