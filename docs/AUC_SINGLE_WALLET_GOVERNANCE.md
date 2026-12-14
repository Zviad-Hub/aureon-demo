# AUREON Treasury Ownership and Governance — Single Founder Wallet

Status: **SINGLE-FOUNDER OWNER AND PERSONAL ALLOCATION RECIPIENT CONFIRMED — READ-ONLY ADDRESS CONNECTION TESTED — DO NOT DEPLOY WITHOUT FINAL RELEASE APPROVAL**

## 1. Founder decision

The founder has chosen to manage AUREON directly through one founder-controlled EVM wallet. A multisig is not part of the selected initial governance model.

The connected founder wallet candidate for Vault and segment ownership is:

`0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc`

- Vault owner: this founder wallet.
- Owner of the four segment contracts: this founder wallet.
- Personal 100,000 AUC allocation recipient: explicitly confirmed by the founder as this same address on 14 December 2026.
- Treasury reserve: 99,900,000 AUC remains held by the Treasury Vault contract, not by the founder EOA.

The founder has explicitly confirmed that this same address is both the intended Vault/segment owner and the recipient of the 100,000 AUC personal allocation. No other person or signer is to receive governance authority. The Vault itself remains a separate smart-contract address. Fresh in-wallet address and Sepolia-network reconfirmation is still required immediately before deployment; this decision is not transaction authorization.

## 2. What has actually been verified

- On 14 December 2026, the isolated AUREON console reported the intended address connected through OKX.
- The console reported session namespace `eip155:11155111`, matching Ethereum Sepolia (chain ID 11155111).
- This confirms the read-only wallet connection and reported network for the console test only.
- It is not a cryptographic signature, proof of exclusive key custody, proof that the connected account can authorize a transaction, or deployment authorization.
- No AUC token, segment contract or Treasury Vault has been deployed.
- The old shared demo treasury and previously used personal wallet are not substitutes for the intended founder wallet.

## 3. Contract control model

- The four segment contracts and Treasury Vault are initialized with the founder wallet as owner.
- The Vault uses two-step ownership transfer; a new owner must explicitly accept ownership.
- Normal Vault segment releases require a 48-hour timelock.
- The emergency release path is restricted to Game Treasury and capped at 1,000,000 AUC, with a 10-minute delay. It is not a general-purpose treasury withdrawal path.
- The owner can pause Vault requests/executions and resume after review.
- AUC supply is fixed at 100,000,000; the token has no owner, mint, tax, pause or upgrade path.
- The 99,900,000 AUC reserve remains in the Vault initially. Segment budgets stay unconfigured until a separate policy decision.

## 4. Single-wallet risk controls

A single founder wallet is simpler to operate but concentrates control and key-loss risk. Before deployment and any later real-value use:

- Keep the recovery phrase offline and never enter it into this site, GitHub, Supabase, a browser form or chat.
- Prefer a hardware-backed wallet for the controlling account and maintain a separately secured offline recovery procedure.
- Never approve an unexplained transaction or a transaction on a network other than Sepolia during this test phase.
- Review every transaction's target contract, method, arguments, amount and network in OKX.
- Keep the 48-hour normal release delay; do not shorten it for convenience.
- Record all contract addresses, transaction hashes and ownership changes in an append-only deployment register.
- Treat a lost or compromised founder key as an incident: stop operations, pause where safely possible, verify a replacement wallet independently, and use the documented two-step ownership transfer only after reviewing its exact consequences.
- A pause is not a substitute for secure key custody; the same owner key currently controls pause and resume.

## 5. Mandatory safety boundaries

- Never request or store a seed phrase, private key, wallet password, recovery code or OTP.
- A read-only wallet connection is not a signature and is not deployment authorization.
- No assistant, app, backend or automation may sign or submit an irreversible financial transaction on the founder's behalf.
- No mainnet, real-value wagering, deposits, withdrawals or cash-out are authorized by this decision.
- The contracts are an unaudited testnet foundation, not production-ready software. Independent security review and jurisdictional legal review remain required before any mainnet or real-value use.

## 6. Sepolia release gate

Do not deploy the four segment contracts, Vault or AUC token until all of the following are true:

1. The founder reconnects the intended OKX wallet and independently confirms the address and Sepolia network in the wallet UI.
2. The exact source commit, compiler settings and dependencies are frozen and all tests pass from that commit.
3. The complete deployment sequence and every constructor argument are reviewed.
4. The deployment console can submit only the exact reviewed transactions through the connected wallet without exporting secrets.
5. The founder gives informed approval for the specific Sepolia deployment transaction sequence.

The connection-only console test does not satisfy these release gates by itself.
