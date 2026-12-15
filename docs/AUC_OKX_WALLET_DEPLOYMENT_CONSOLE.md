# AUREON OKX Wallet Deployment Console — Integration Plan

Status: **IMPLEMENTATION PREPARATION — no wallet is connected and no transaction is sent by this document.**

## Goal

Provide a founder-friendly Sepolia deployment console that connects to the founder's existing OKX Wallet without exporting a seed phrase or private key. The console must use the wallet's own signing and confirmation screens. It must never collect wallet passwords, OTPs, recovery phrases, or private keys.

## Supported connection approach

Use the official OKX Connect UI SDK for EVM DApps:

- Package: `@okxconnect/ui`
- Official integration guide: https://web3.okx.com/onchainos/dev-docs/wallet/dapp-connect/app-connect-evm-ui
- Official EVM connection overview: https://web3.okx.com/onchainos/dev-docs/wallet/dapp-connect/okx-wallet-integration-introduction
- OKX's current guide describes mobile App Wallet and desktop browser-extension connection paths. The UI SDK is recommended for one-time, multi-end access.
- The current EVM UI guide says OKX App version 6.90.1 or later is required for that integration path.

The user's Social Login wallet is supported by OKX Wallet as a wallet type, but the exact combination of this user's Social Login account, app version, device, and Sepolia signing path must be proven with a harmless connection/address/network check before any deployment transaction. Do not promise compatibility until this test succeeds.

## Required connection flow

1. Load the official SDK from a pinned project dependency; do not load an unverified wallet script from an arbitrary CDN.
2. Initialize the SDK with AUREON DApp metadata and a clear return strategy.
3. Request only the EVM Sepolia namespace: `eip155:11155111`.
4. Connect and read the returned account and chain from the established session.
5. Compare the connected address with the founder address recorded in the deployment manifest. Do not silently accept another account.
6. If the active chain is not Sepolia, show a clear network warning and request a wallet-mediated chain switch/add operation only after explaining it. Never silently fall back to Ethereum Mainnet.
7. Show a read-only connection status and disconnect option.
8. Before enabling deployment, perform read-only checks against the Sepolia RPC and display the expected chain ID and account.

## Transaction safety model

- Connecting a wallet is not authorization to deploy.
- Do not call `openModalAndSign` for deployment. Each deployment/configuration transaction must be separately prepared and reviewed.
- Use the SDK's documented request interface for one `eth_sendTransaction` at a time, after displaying the exact contract creation or method call, decoded constructor arguments, destination, value, and estimated gas.
- The wallet itself must present the transaction confirmation. The founder independently checks the OKX prompt and confirms or rejects it.
- Never batch deployment or configuration transactions into one unexplained approval. Each contract deployment and each one-time wiring call must be reviewed separately; the initial deployment deliberately omits segment-budget configuration.
- Never request token approvals as part of deployment; the current deployment sequence does not require an ERC-20 allowance.
- After broadcast, wait for a successful receipt and verify deployed bytecode and on-chain state before enabling the next step.
- If a transaction is rejected, times out, reverts, or produces unexpected output, stop and reconcile the chain before continuing.
- Never display "deployed" based only on a UI click or wallet submission response.

## Planned deployment wizard

The wizard must follow the fixed order in `AUC_SEPOLIA_DEPLOYMENT_RUNBOOK.md`:

1. Four segment contracts.
2. Treasury Vault with the four verified segment addresses.
3. Fixed-supply AUREON token with the confirmed founder address and Vault address.
4. Vault one-time token configuration.
5. Four segment Vault/token configurations.

Each step displays the exact source commit, compiler settings, contract name, constructor arguments, transaction hash, resulting address, and independent read-back checks. The wizard must stop if any check fails.

## Separation of duties

- Public RPC reads and bytecode verification may run without wallet access.
- Transaction signing happens only in the connected OKX wallet.
- No private key or seed phrase is ever entered into the console, browser, repository, Supabase, or chat.
- The console is a deployment aid, not a contract audit and not a replacement for the independent review required before real-value use.
- The first version is Sepolia-only. Mainnet must be blocked by a hard chain-ID guard.

## Implementation gates

- [x] Pin exact direct package versions: `@okxconnect/ui@1.9.1` and `vite@8.4.2`.
- [x] Generate and commit `deployment-console/package-lock.json` (lockfile v3) from the pinned manifest using GitHub Actions; verify a clean `npm ci`, console tests and production build.
- [x] Pin transitive `@stablelib/ed25519` to 2.1.0 to address the reported signature-malleability advisory; repeat `npm audit` and confirm zero known advisories in the current dependency tree.
- [x] Build the connection-only screen first (read-only address/network inspection; no signing or transaction APIs).
- [x] Permit a harmless read-only address/network connection test before the new founder address is configured; this state is explicitly not founder verification or deployment authorization.
- [ ] Verify the actual Social Login wallet can connect and report the expected address on Sepolia, then separately configure and reconfirm the new founder address.
- [x] Unit-test wrong-account, wrong-chain, malformed-address and missing-account rejection paths, including inconsistent chain metadata.
- [ ] Test user rejection, disconnect, reconnect, timeout, and mobile return-to-DApp behavior.\n- [x] Lockfile generation workflow completed successfully on the foundation branch (Node.js 22, `npm ci`, console tests and production build).
- [x] Dependency audit after the StableLib override: 0 info, low, moderate, high or critical advisories.
- [ ] Add one-transaction-at-a-time deployment only after the connection-only screen passes.
- [ ] Run end-to-end tests against Sepolia test deployments before asking the founder to deploy the real AUC preparation contracts.

No deployment or wallet transaction is performed by this plan.
