# AUREON Sepolia Deployment Runbook

Status: **PREPARATION ONLY — NO CONTRACTS DEPLOYED; DO NOT EXECUTE UNTIL THE RELEASE GATES ARE MET**

This runbook defines the exact deployment order and verification checklist for the current testnet-only contract architecture. It deliberately does not contain a private key, seed phrase, RPC secret, or automatic transaction signer.

## 1. Safety boundary

**Founder-wallet connection check:** the intended founder-controlled OKX EVM address is `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc`. On 14 December 2026, the read-only AUREON console reported this address in an OKX session on Ethereum Sepolia (chain ID 11155111). This completes the harmless address/network connection test. It does not constitute a cryptographic signature, prove exclusive key custody, or authorize deployment. Reconfirm the same account and network inside OKX immediately before any separately approved deployment.

- Target chain: Ethereum Sepolia only (chain ID 11155111).
- Intended Vault and four segment owners: the connected founder-controlled address above, subject to fresh reconfirmation at deployment. The founder selected direct personal management without multisig.
- The founder explicitly confirmed that the `personalWallet` constructor argument for the 100,000 AUC allocation must be the same address as the intended founder owner: `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc`. Reconfirm the full address and Sepolia network inside OKX immediately before deployment; this confirmation does not authorize a transaction.
- The 99,900,000 AUC reserve is held by the separate Treasury Vault contract, not by the founder EOA.
- Do not export the OKX wallet, reveal a recovery phrase, paste a private key into GitHub, Supabase, browser source, a deployment website, or this chat.
- Do not use Mainnet. Do not send real ETH or other real-value assets.
- Do not deploy from a browser page or script that asks for the wallet's private key.
- A wallet connection is not itself approval. Inspect every transaction's network, contract, method and arguments in the OKX confirmation screen.
- The current contracts are a testnet foundation, not audited production software. Sepolia deployment does not authorize deposits, withdrawals, cash-out, or real-value play.

## 2. Release gates before the first transaction

- [ ] Reconnect the intended OKX account immediately before deployment and independently compare the full address and Sepolia network in OKX.
- [ ] Freeze and record the exact Git commit to be deployed.
- [ ] Confirm the deployment interface can use the connected OKX wallet without exporting secrets.
- [ ] Reproduce compilation and all tests from the frozen commit.
- [ ] Review the exact Solidity source, compiler version 0.8.24, optimizer settings and pinned OpenZeppelin dependency.
- [ ] Confirm the four segment contracts and Vault are the exact tested versions.
- [ ] Prepare a deployment record with each transaction hash and resulting contract address.
- [ ] Confirm the wallet has only a modest amount of Sepolia test ETH for deployment gas.
- [ ] Review every exact constructor argument and configuration call before the corresponding OKX confirmation.

If any item cannot be verified, stop before signing.

## 3. Required deployment order

The Vault constructor requires all four segment addresses to already be deployed contracts. Therefore, the order is fixed:

### Step A — deploy four isolated segment contracts

Deploy each with the connected founder OKX address as `initialOwner`:

1. `AureonGameTreasury(initialOwner)`
2. `AureonPlayerProtectionReserve(initialOwner)`
3. `AureonJackpotTreasury(initialOwner)`
4. `AureonCompanyTreasury(initialOwner)`

After each deployment, record the contract address and transaction hash. Verify deployed bytecode exists and `owner()` equals the confirmed founder address. Verify each contract's `expectedSegment()` returns respectively 0, 1, 2, and 3.

### Step B — deploy the Vault

Deploy:

`AureonTreasuryVault(initialOwner, gameTreasury, playerProtectionReserve, jackpotTreasury, companyTreasury)`

Use only the four addresses recorded in Step A, in that exact order. Verify:
- owner is the confirmed founder address;
- `segmentRecipient(0..3)` exactly matches the four deployed segment addresses;
- all four recipients are distinct contracts;
- `tokenConfigured()` is false;
- `pendingReserved()` is zero.

### Step C — deploy the fixed-supply token

Deploy:

`AureonToken(personalWallet, treasuryVault)`

Use the independently reconfirmed founder OKX address as `personalWallet` only after the founder explicitly confirms that the personal allocation recipient is the same address as the Vault owner. Otherwise use the separately confirmed recipient. The Vault argument must be the address from Step B. The token constructor also checks that this treasury recipient has deployed contract bytecode, reads and freezes all four segment recipients from that Vault, and rejects invalid or duplicate segment destinations. It blocks direct AUC transfers to those four segments unless the Vault is the sender. Passing an ordinary EOA or a contract without the Vault segment-recipient interface reverts. These checks are not a substitute for independently verifying that the address is the exact Vault deployed in Step B.

Immediately verify:
- `name() == "AUREON"`;
- `symbol() == "AUC"`;
- `decimals() == 18`;
- `totalSupply() == 100000000 * 10^18`;
- personal wallet balance equals `100000 * 10^18`;
- Vault balance equals `99900000 * 10^18`;
- token has no owner, mint, pause, tax or upgrade function.

Do not continue if any value differs.

### Step D — configure the Vault token

From the founder owner wallet, call once:

`AureonTreasuryVault.configureToken(tokenAddress)`

Verify `tokenConfigured()` is true and `token()` equals the token address. The Vault also reads the token's immutable `treasuryVault()` value and rejects any token not bound to this exact Vault. A second call must fail.

### Step E — configure each segment's Vault and token

For each of the four segment contracts, using the founder owner wallet:

1. Call `configureVault(vaultAddress)`.
2. Verify the transaction succeeds and `vault()` equals the deployed Vault.
3. Call `configureToken(tokenAddress)`.
4. Verify `token()` equals the deployed token and `tokenConfigured()` is true.
5. Verify `segmentBalance()` is initially zero.

The segment's `configureVault` performs an on-chain reciprocal check that the Vault registers that exact contract in the segment's fixed slot. A swapped or incorrect Vault must revert.

### Step F — preserve the initial locked-reserve state

**Do not call `configureSegmentBudgets` during the initial deployment.** The approved initial state is that all 99,900,000 AUC remains in the Vault and all four segment budgets remain unconfigured and zero. This is intentional; the allocation policy is not frozen. Verify `segmentBudgetsConfigured() == false`, each segment's balance is zero, and no budget configuration transaction was sent. Budget configuration is a separate, later, one-time governance decision and must not be added merely to complete deployment.

## 4. Post-deployment verification

Record all values in a deployment manifest:
- chain ID and deployment date/time;
- frozen source commit;
- deployer / owner address;
- four segment addresses and deployment transaction hashes;
- Vault address and deployment transaction hash;
- token address and deployment transaction hash;
- all configuration transaction hashes;
- verified token supply and initial balances;
- verified Vault recipients, owner, delays, emergency cap, pause state and unconfigured segment-budget state;
- explorer links for every transaction and contract.

Read all values back from the chain using a trusted RPC / explorer. Do not rely only on the deployment interface's success toast. Independently compare source and deployed bytecode / verified source where the explorer supports it.

## 5. Important operational limitation

The initial deployment only establishes the fixed-supply token and locked reserve foundation. It does not activate:
- player claims or withdrawals;
- game settlement in real AUC;
- jackpot registration, randomness verification or payout;
- Company Treasury withdrawals;
- admin dashboard approval execution;
- automatic gas funding.

The four segment contracts deliberately have no outbound transfer function. The Vault can release only to its fixed segment addresses after the configured delay; it cannot pay players or move funds directly to the founder's personal wallet.

Do not fund a segment or create real-value game obligations until its own audited release logic, accounting invariants, backend integration and legal approvals are complete. The AUREON token freezes the four segment destinations from the Vault at construction and rejects AUC transfers to them unless the Vault itself is the sender. This ensures AUC segment funding passes through the Vault's delay and budget controls. Other ERC-20 tokens and native ETH can still be accidentally sent to a segment and may be unrecoverable; do not send them directly.

## 6. Founder signing procedure

For every transaction, show the founder:
- exact network (Sepolia);
- contract address being called or created;
- function name and decoded arguments;
- token amount and recipient, if any;
- expected gas and transaction purpose;
- whether the action is irreversible or one-time.

The founder must approve each exact transaction in OKX. Never ask the founder to approve an unexplained batch or a transaction whose decoded details do not match this runbook. If OKX shows Mainnet, an unknown recipient, an unexpected token approval, or an unrecognized method, reject and stop.

## 7. Current status

No AUREON token, segment contract or Vault has been deployed. This runbook is a preparation artifact only. Independent smart-contract audit and jurisdictional legal review remain mandatory before any mainnet or real-value use.

## 8. Read-only post-deployment verifier

The repository includes `scripts/verify-sepolia.js`. It reads public contract addresses and a public Sepolia RPC endpoint; it does not require a private key, connect a signer, or submit transactions.

After deployment:
1. Copy `.env.example` to a local `.env` file (never commit `.env`).
2. Fill in the founder, token, Vault and four segment addresses from the deployment manifest.
3. Install the pinned project dependencies with `npm ci`.
4. Run `npm run verify:sepolia`.

The verifier checks chain ID 11155111, contract bytecode presence, token name/symbol/decimals/supply and initial balances, Vault owner/token/configuration/delays/emergency cap, all four fixed segment slots and their initial unconfigured budget state, and each segment's owner/token/Vault/one-time configuration. Keep segment budgets unconfigured for the initial baseline check; do not populate budget values or call `configureSegmentBudgets`. It prints PASS only when all programmed checks match. The initial-baseline verifier also requires zero pending Vault reservations and zero balances in all four segments, so it must be run before any Vault release or direct token transfer.

This verifier is intended for the immediate post-deployment baseline check, before any founder tokens are transferred or Vault funds are released. Its exact founder/Vault balance assertions are initial-allocation checks; after assets move, those two checks are expected to fail and must not be mistaken for evidence of a broken token. This verifier is a second read-only check, not a source-code audit or a substitute for explorer/source verification. Do not populate it with guessed addresses. It is expected to fail before deployment because the addresses are placeholders.

## 9. OKX wallet connection preparation

See [AUC_OKX_WALLET_DEPLOYMENT_CONSOLE.md](./AUC_OKX_WALLET_DEPLOYMENT_CONSOLE.md) for the official OKX Connect UI SDK integration plan. The read-only connection test has succeeded for the intended founder address on Sepolia; this remains separate from transaction-signing and deployment authorization. Do not add transaction capabilities until the owner has completed a fresh reconnection and approved the exact deployment sequence. Never export the wallet or enter recovery credentials into the DApp.
