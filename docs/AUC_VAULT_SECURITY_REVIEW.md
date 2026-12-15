# AUREON Treasury Vault — Focused Security Review

Status: **PRELIMINARY SOURCE REVIEW — NOT AN AUDIT OR DEPLOYMENT APPROVAL**

Review scope:
- `contracts/AureonTreasuryVault.sol`
- `contracts/AureonSegmentBase.sol`
- `test/AureonTreasuryVault.test.js`

This review is limited to the current source snapshot. It does not establish deployed bytecode identity, economic suitability, wallet custody safety, or production readiness.

## 1. Controls observed in source

- Segment destinations are fixed at Vault construction and must be nonzero deployed contracts.
- Duplicate segment destinations are rejected.
- Token wiring and the four segment budgets are one-time operations.
- The sum of configured budgets cannot exceed the Vault's token balance at configuration time.
- Each segment has its own budget, pending amount and released amount.
- New requests must fit both the segment's remaining budget and the Vault's unreserved token balance.
- Pending requests reserve funds globally and against their own segment.
- Cancellation releases only the cancelled request's global and segment reservation.
- Execution marks the request final and updates reservation/release accounting before the ERC-20 transfer; the function is guarded against reentrancy and uses SafeERC20.
- Normal requests have a 48-hour delay. Emergency requests are limited to Game Treasury and 1,000,000 AUC per request, with a 10-minute delay.
- Vault pause blocks new requests and execution. It does not pause game wagers, player claims, jackpot awards, company withdrawals, or backend signing.
- The Vault has no general owner withdrawal, arbitrary destination, budget-edit, or segment-recipient update function.
- Segment foundation contracts have no outbound token transfer function.

## 2. Important trust assumptions and unresolved risks

1. **Owner key control:** the Vault owner can create and cancel requests, configure the token and permanently set budgets. The current design has one owner. A compromised owner key can create malicious requests within the configured segment limits. The delay gives a response window but is not a substitute for secure key custody.
2. **Emergency window:** the 10-minute emergency delay is intentionally shorter than the normal delay. It is a high-risk path and must remain limited to Game Treasury and its own remaining budget. This review does not certify that 10 minutes is sufficient for monitoring or intervention.
3. **Recipient contract identity:** constructor checks prove that each recipient has code and is unique; they do not prove that the code is the intended audited segment implementation. Deployment must verify each address, source, bytecode and expected segment slot.
4. **Token identity:** the Vault accepts a one-time token contract address with code. Deployment must verify that this is the exact fixed-supply AUREON token, not merely any contract.
5. **Segment ownership:** Vault ownership and segment ownership are separate controls. Deployment records must verify the intended owner on every contract and test the two-step ownership-transfer process before any live use.
6. **Segment payout logic:** the four segment contracts are currently locked-balance foundations. They do not yet implement player claims, game settlement, jackpot awards or company withdrawals. Funds sent to them are not thereby withdrawable.
7. **Accounting:** immutable budgets are ceilings, not approved operating allocations. The test fixture values are illustrative only and must never be copied into deployment parameters without a separate founder decision.
8. **External token behavior:** SafeERC20 handles common ERC-20 return conventions, but deployment still depends on the exact reviewed AUREON token implementation and verified bytecode.

## 3. Added regression coverage

The Vault test suite now additionally checks:
- interleaved reservations across all four segments;
- aggregate pending reservation accounting through cancellation and subsequent execution;
- that cancellation restores only the cancelled segment's pending allowance;
- that an emergency request cannot exceed the Game Treasury's configured remaining budget.

These are regression tests, not formal verification or fuzz/invariant proof.

## 4. Required checks before any Sepolia deployment

- Compile and run the complete test suite on the exact commit intended for deployment.
- Add fuzz/property tests for arbitrary sequences of request, cancel, pause, resume and execute operations.
- Verify all constructor arguments, recipient code, segment slot mapping, owner addresses and token wiring independently.
- Verify the token's fixed 100,000,000 AUC supply and exact 100,000 / 99,900,000 allocation after deployment.
- Configure segment budgets only after the founder has approved exact values and the amounts have been independently checked.
- Verify all contract addresses and source/bytecode on the Sepolia explorer.
- Conduct an independent smart-contract security review before any real-value or mainnet use.

## 5. Explicit non-claims

This document does not claim that the contracts are audited, production-ready, deployed, funded, or connected to the live AUREON game. No wallet signature or blockchain transaction is authorized by this review.
