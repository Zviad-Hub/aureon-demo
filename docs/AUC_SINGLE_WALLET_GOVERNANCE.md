# AUREON Single-Wallet Treasury Ownership and Governance

Status: **FOUNDER DECISION RECORDED — SINGLE OKX WALLET; NO MULTISIG**

## 1. Confirmed founder decision

AUREON will not use a multisignature wallet. The sole owner/administrator for the Treasury Vault will be the founder's personal OKX wallet:

`0xe911afbf2f2364b7c5038c2b7f0c213af47fb345`

No additional admin wallets, co-signers, M-of-N threshold or custom multisig are part of the approved design. The founder's personal 100,000 AUC allocation remains separate from the 99,900,000 AUC held by the Treasury Vault.

This is a design decision only. The contracts are not deployed, and the address must be independently verified in OKX at the time of any future transaction.

## 2. Ownership model

- The founder's OKX wallet is the single owner for the Vault and any future owner-controlled treasury configuration.
- No private key, seed phrase, wallet password, recovery code or OTP is to be shared with ChatGPT, GitHub, Supabase or a website.
- The founder reviews and confirms each exact wallet transaction in OKX.
- No app, backend, assistant or automation may sign or submit an irreversible financial transaction on the founder's behalf.
- The founder allocation remains at the founder wallet; it is not automatically moved into the Vault.

## 3. Security controls that do not require multisig

Single-wallet ownership does not mean unrestricted transfers. Retain and strengthen:
- fixed token supply and no mint/upgrade path;
- fixed segment destinations and one-time configuration;
- immutable segment boundaries and no generic sweep;
- 48-hour normal and 10-minute emergency request delays where approved;
- the 1,000,000 AUC emergency per-request cap;
- source-side solvency, liability, earmark and destination-capacity checks before any future reallocation;
- request cancellation before execution and complete on-chain event records;
- pause controls and a documented incident/recovery checklist;
- independent code review and off-chain review evidence before high-impact recovery actions.

The emergency delay never bypasses eligibility, protected obligations, pause state or accounting checks.

## 4. Single-wallet risks and mitigations

A single owner key creates concentration risk: loss, compromise or unavailability of the OKX account can block or expose owner-controlled operations. Before real-value use:
- enable the strongest account and device security supported by OKX;
- keep recovery methods private and offline where appropriate;
- verify the destination, network, amount and transaction details on the trusted OKX device;
- test ownership handover and recovery procedures on Sepolia;
- consider a time-delayed, narrowly scoped recovery process that still requires the founder's own wallet to authorize it;
- obtain an independent smart-contract security review.

No recovery process may silently add another owner or signer. Any future change to the single-wallet decision requires the founder's explicit approval.

## 5. Operational rule

The deployment console may connect and display verified transaction details, but it must remain non-signing until the founder explicitly approves a specific transaction in OKX. No automatic signing, hidden approvals or batch authorization.

## 6. Explicitly out of scope

This design does not deploy a wallet or contract, change ownership, sign transactions, transfer tokens, or authorize mainnet use. It records the founder's single-wallet governance choice; it does not establish that single-key custody is risk-free.
