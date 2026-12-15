# AUREON — Game Round Authority Boundaries

Status: **DESIGN CONTROL — NOT AN ABI, NOT DEPLOYED, NO AUC WAGERING ENABLED**

This document defines the minimum authority separation required before implementing the Game Treasury round ledger. It intentionally does not select a randomness provider, stake custodian, relayer, verifier, or signing key.

## 1. Security objective

No single browser, backend process, relayer, founder-owner action, or ordinary transaction submitter may invent a winning result, increase a payout, redirect a player's destination, release protected reserves, or finalize an unproven round.

The on-chain ledger must accept only transitions whose prerequisites are independently verifiable from immutable round terms and the selected proof/custody protocols.

## 2. Capability matrix

| Actor / component | May do | Must never be able to do |
|---|---|---|
| Player wallet | Authorize the player's own participation and later initiate a claim for an already-funded liability. | Change round terms after acceptance, choose a winning result, claim another player's liability. |
| Browser / game client | Display terms, request a round, display verified chain state and proof status. | Be the source of truth for stake payment, randomness, result, payout amount, or paid status. |
| Backend coordinator | Relay requests, monitor confirmations, assemble proof data, submit permitted transitions, reconcile receipts. | Set result or payout, change frozen wallet, create an unpaid liability, bypass proof/finality, or custody protected reserves. |
| Transaction relayer / opener | Submit a valid round-opening request under the eventual authorization policy. | Grant itself economic authority merely by paying gas; choose arbitrary player, stake, paytable, max exposure, or recipient. |
| Stake custodian (not selected) | Prove actual stake custody and execute only policy-defined refunds/settlement handling. | Treat a browser callback or unconfirmed transfer as deposited stake; spend funds outside the frozen custody policy. |
| Randomness / result verifier (not selected) | Verify the selected protocol's proof and derive the outcome from frozen round terms. | Accept caller-supplied winning symbols or payout; finalize without the required proof and finality conditions. |
| Game Treasury | Store immutable round terms, reserve maximum exposure, enforce state transitions, and account for exact proof-derived obligations. | Pay arbitrary recipients, exceed reserved exposure, use another segment's funds, or let an owner manually set wins. |
| Treasury Vault | Enforce fixed segment/token routing and atomically move exact finalized funding to Player Protection. | Accept arbitrary token, source, destination, amount, or use transit funds as budget surplus. |
| Player Protection | Record only the exact liability backed by the same atomic funding transaction; protect aggregate solvency and claims. | Create unfunded liabilities, alter a funded amount/wallet, or require founder approval for ordinary finalized claims. |
| Founder / Vault owner | Perform only explicitly designed owner-governed configuration, pause/recovery and delayed reserve governance actions. | Set game outcomes, approve routine player withdrawals, rewrite round terms, or bypass proof and accounting invariants. |

A relayer is a transport role, not a trust role. A backend is an orchestration role, not an outcome authority.

## 3. Round-opening authorization gate

A round may be opened only when all of the following are fixed and checked:

1. A unique round identifier is unused.
2. The player's identity and destination wallet are authenticated under the selected wallet-binding policy.
3. The chain ID, Game Treasury address, AUC token address, game version, paytable version, randomness protocol version and nonce are fixed.
4. Stake amount and the exact stake-custody/refund policy are fixed.
5. Maximum player-directed outflow is computed from the immutable versioned paytable, not supplied as an unchecked caller value.
6. The Game Treasury reserves that maximum exposure before the round can accept a stake.
7. The round cannot be changed to another player, wallet, stake, version, or exposure after acceptance.

**Current blocker:** stake custody and refund design are not selected. Therefore no production round-opening function should yet treat an off-chain payment notification as a confirmed stake.

## 4. Result-finalization gate

A result can be finalized only if:

- the round is in the exact expected pre-final state;
- the required stake custody proof is valid and sufficiently final;
- the selected randomness protocol proof is valid for this round's frozen request/nonce and protocol version;
- the result is deterministically derived from that proof and the frozen game/paytable version;
- the payout is deterministically calculated on-chain or independently checked against the immutable paytable;
- exact payable amount is no greater than the reserved maximum exposure;
- the round is not void, refunded, cancelled, disputed, or already finalized.

No function may accept arbitrary `winningSymbols`, `result`, `payoutAmount`, or `recipient` from an untrusted caller as authoritative input.

A proof-submission transaction may carry proof bytes or a unique proof/request identifier. Those inputs are evidence to verify, not authority to choose the result.

## 5. State-transition authority

| Transition | Required authority / evidence | Forbidden shortcut |
|---|---|---|
| Requested → Exposure reserved | Valid opening authorization + immutable terms + sufficient available balance | Browser-only state or backend database row |
| Exposure reserved → Stake confirmed | Selected custody contract / verifier evidence and finality policy | Client says “paid” |
| Stake confirmed → Randomness pending | Frozen request ID/nonce and selected protocol adapter | Caller chooses seed or result |
| Randomness pending → Result finalized | Valid proof, deterministic derivation, payout cap and finality | Owner/admin manually enters a win |
| Result finalized → Settlement funded | Exact atomic Game Treasury → Vault → Player Protection operation | Marking a database row as paid |
| Verified loss → Loss finalized | Same proof/finality requirements; exact zero player-directed payable | Freeing exposure before result finality |
| Any eligible pre-final state → Void/refund | Explicit deterministic timeout/failure policy and verified refund source | Arbitrary cancellation that strands a player's stake |
| Funded liability → Paid | Player claim and verified on-chain transfer receipt | Backend marks paid before canonical receipt |

## 6. Separation of money and result authority

- Randomness verification determines the result; it does not custody player funds.
- Stake custody proves principal was actually received; it does not determine the result.
- Game Treasury reserves and accounts for the maximum outflow; it does not trust a caller's payout number.
- Vault routes exact finalized funding; it does not choose the beneficiary or amount.
- Player Protection records funded liabilities and processes player claims; it does not invent wins.
- The founder's personal OKX wallet remains the intended Vault owner, not an oracle, result signer, or routine withdrawal approver.

## 7. Failure, pause and recovery rules

- Any failed validation reverts the attempted transition without consuming exposure or obligation.
- A pause blocks new rounds and any explicitly unsafe transition, but must not erase existing round records or funded player liabilities.
- Existing funded player claims must remain available under their own claim rules while new play is paused.
- A timeout is not proof that a transaction failed. Before retrying, reconcile canonical chain state by unique round/settlement ID.
- A disputed or reorganized round remains reserved until the deterministic dispute/refund policy resolves it.
- Replays, duplicate proof submissions, duplicate settlement IDs and concurrent transitions must be idempotently rejected.
- No emergency path may turn an unverified result into a payable result or bypass the atomic funding route.

## 8. Decisions intentionally left open

The following are still required before production Solidity implementation:

1. Stake custody, confirmation depth, refund source and reorganization handling.
2. Randomness protocol, verifier implementation, request lifecycle, timeout and finality.
3. Versioned paytable, odds, RTP, gross/net payout definition and maximum outflow.
4. Round-opening authorization and player-wallet binding.
5. Game operating buffer and protected-liquidity policy.
6. Exact 7% / 93% allocation bases, jackpot carve-out, rounding and dust rules.

No provider, signer, key custody model, or economic parameter is silently selected here.

## 9. Implementation gate

Only after the above decisions are specified may the next Solidity step implement the round ledger. That first implementation must remain transfer-free and must include:

- immutable round records and unique IDs;
- aggregate open exposure and outstanding obligations;
- guarded state transitions with no owner-set result;
- deterministic payout cap checks;
- pause/replay/concurrency protections;
- unit, adversarial, fuzz and invariant tests.

The existing pure arithmetic library remains a calculation helper only. A separate storage-backed `AureonGameRoundLedger` prototype now implements basic round records, exposure/obligation counters and guarded state transitions; its eight Hardhat tests passed as part of a 54-test GitHub Actions run, including a deterministic 20-round aggregate invariant sequence. It remains an internal library exercised through an unrestricted test-only harness, not integrated into `AureonGameTreasury`. It does not authenticate callers, verify custody or randomness, enforce pause/finality policy, perform atomic funding, transfer tokens, or authorize withdrawals. Production integration remains blocked by the decisions above.

## 10. Deployment boundary

This document is engineering design, not an audit, legal opinion, deployment authorization, or proof that the system is production-ready. The AUC contracts remain a Sepolia preparation track; the live DEMO_AUC game is unchanged. No deployment, token transfer, or real-value wagering is authorized.
