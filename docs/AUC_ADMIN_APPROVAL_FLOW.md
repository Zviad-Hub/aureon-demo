# AUREON Financial Approval and Emergency Control Center

Status: **UI / workflow specification — not yet implemented or connected to wallet signing**

## Purpose
The administrator application must provide a clear request queue for financial movements. The interface is a control surface; the smart contracts remain the enforcement layer.

## Request card fields
Every request card must show:
- unique request ID and creation time;
- request category and reason;
- source segment / source wallet;
- destination segment / destination contract;
- amount and token symbol;
- current source and destination balances;- segment's immutable approved budget, amount already released, amount pending, and remaining budget; 
- projected balances after execution;
- remaining Player Protection liabilities and coverage, where relevant;
- request type (normal / emergency);
- timelock end time;
- on-chain transaction hash and final receipt status, if submitted.

## Actions
- **Approve:** asks the connected OKX wallet to sign the corresponding on-chain proposal/authorization transaction. The UI must display the exact network, contract, function, recipient, amount and estimated gas before the wallet prompt. Approval starts the on-chain timelock; it does not mean funds have already moved.
- **Reject:** cancels or rejects the pending request. For an on-chain request, the owner signs the cancellation transaction. For an off-chain request not yet submitted on-chain, the application records a rejected status and no token movement occurs.
- **Execute:** after the contract-enforced delay, anyone may submit the execution transaction for an already-approved request. The UI must show completion only after a successful receipt and balance verification.
- **Emergency Pause:** a separate, clearly distinguished action that pauses the contracts which actually implement pause controls. The Vault pause alone does not automatically pause the game, player claims, jackpot contract, or every other segment.
- **Resume:** available only after incident review and checks. Each contract needs its own explicit recovery policy.

## Player withdrawals are not owner-approval requests

Ordinary player withdrawals of finalized, funded AUC liabilities are deliberately excluded from this owner approval queue. They must be processed automatically without founder OKX confirmation or routine admin approval. The player initiates their own claim; a dedicated, isolated backend authorization service may authorize only the exact verified liability under strict on-chain limits. The initial claim may require the player's own wallet signature and gas; this is not a founder approval. If the player claim service is unavailable, the request remains unpaid and is retried only after safe chain reconciliation. The admin interface may display read-only monitoring and exceptions, but must not create a manual approval dependency for ordinary payouts.

## Financial request types
The request queue should support:
- personal OKX wallet -> Game Treasury;
- Treasury Vault -> Game Treasury;
- Treasury Vault -> Player Protection;
- Treasury Vault -> Jackpot Treasury;
- Treasury Vault -> Company Treasury;
- return of surplus from a segment to the Vault, but only if that segment's contract explicitly permits it;
- changes to a segment's authorized parameters or approved contract version;
- Emergency funding request for Game Treasury.

## Important source-wallet boundary
The Treasury Vault cannot pull tokens from the founder's personal OKX wallet. A personal-wallet transfer is a normal ERC-20 transfer initiated and signed by the founder's OKX wallet. The UI can prepare the transaction and show it for approval, but it cannot execute without that wallet signature.

## Safety requirements
- Never infer approval from a UI button click alone.
- Never display a request as completed before the transaction receipt succeeds.
- Never let Emergency bypass the destination allowlist, balance checks, timelock, amount cap, or Player Protection restrictions.
- Reject and cancel actions must not move funds.
- No segment may borrow from another segment without an explicit, logged transfer policy.
- Show a warning if the request would reduce a protected segment below its required liability coverage.
- If a protected reserve is underfunded, block new wagers and do not silently transfer another segment's funds.
- Keep a permanent, exportable audit history.
- Do not expose seed phrases, private keys, or signing secrets to the web application or backend.
