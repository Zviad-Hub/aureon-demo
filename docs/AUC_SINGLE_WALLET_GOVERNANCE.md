# AUREON Treasury Ownership and Governance — Decision Pending

Status: **WALLET CONNECTION VERIFIED FOR TESTING — CUSTODY MODEL NOT FROZEN; DO NOT DEPLOY THE VAULT OR TOKEN YET**

## 1. Current verified facts

- Founder-designated candidate personal allocation address: `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc`.
- On 14 December 2026, the isolated AUREON console reported this exact address as connected through OKX.
- The console reported session namespace `eip155:11155111`, matching Ethereum Sepolia (chain ID 11155111).
- This confirms the wallet connection and reported session network for the read-only console test. It is not a cryptographic signature, proof of exclusive key custody, contract ownership, or deployment authorization.
- The previous demo treasury address and previously used personal wallet are not approved substitutes for this candidate.
- No AUC token or Treasury Vault has been deployed.

## 2. Ownership model remains unresolved

Earlier planning discussed multi-signature control (including a 2-of-3 / 3-admin approach). A later repository draft incorrectly recorded a single-wallet/no-multisig decision and included the old demo treasury address. That draft is superseded and must not be treated as founder authorization.

Before deployment, the founder must explicitly settle:
- whether the Vault owner is a single founder wallet or a multi-signature wallet;
- the exact signer set and threshold, if multi-signature is selected;
- the recovery and ownership-transfer process;
- the final Vault owner address or deployed multisig address.

Do not infer this decision from the candidate personal allocation address. The personal 100,000 AUC recipient and the Treasury Vault owner may be different addresses.

## 3. Mandatory security boundaries

- Never request or store a seed phrase, private key, wallet password, recovery code or OTP.
- A read-only wallet connection is not a signature and is not deployment authorization.
- The founder must inspect and approve each exact transaction in OKX or the selected multisig interface.
- No assistant, app, backend or automation may sign or submit an irreversible financial transaction on the founder's behalf.
- Retain fixed supply, no mint/upgrade path, fixed segment destinations, one-time configuration, timelocks, pause/recovery controls and independently reviewed accounting gates.
- No mainnet, real-value wagering, deposits, withdrawals or cash-out are authorized by this document.

## 4. Release gate

Do not deploy the four segment contracts, Vault or AUC token until the custody model is explicitly confirmed, the exact owner address is independently verified, the complete deployment transaction plan is reviewed, and the founder gives informed approval for the specific Sepolia deployment.
