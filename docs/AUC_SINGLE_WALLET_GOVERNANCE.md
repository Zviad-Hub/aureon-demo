# AUREON Treasury Ownership and Governance — Decision Pending

Status: **NOT FROZEN — DO NOT DEPLOY THE VAULT OR TOKEN UNTIL THE FOUNDER CONFIRMS THE CUSTODY MODEL**

## 1. Current verified facts

- The founder supplied candidate OKX EVM address: `0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc`.
- The candidate visually matched the address shown on the OKX Receive screen.
- This visual comparison does **not** prove control of the wallet or confirm that the active account is connected to Ethereum Sepolia.
- The previous demo treasury address and the previously used personal wallet are not approved substitutes for the new candidate.
- No AUC token or Treasury Vault has been deployed.

## 2. Ownership model remains unresolved

Earlier planning discussed multi-signature control (including a 2-of-3 / 3-admin approach). A later repository draft incorrectly recorded a single-wallet/no-multisig decision and included the old demo treasury address. That draft is superseded and must not be treated as founder authorization.

Before deployment, the founder must explicitly settle:
- whether the Vault owner is a single founder wallet or a multi-signature wallet;
- the exact signer set and threshold, if multi-signature is selected;
- the recovery and ownership-transfer process;
- the final owner address or deployed multisig address.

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
