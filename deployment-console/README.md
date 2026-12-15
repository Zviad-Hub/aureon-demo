# AUREON Deployment Console

A separate OKX Connect interface for deploying the reviewed six-contract AUC foundation on Ethereum Sepolia. It is not part of the live game.

## What the console does

1. Connects the founder's OKX wallet on Sepolia (chain ID `11155111`).
2. Verifies the connected address against `VITE_AUC_FOUNDER_WALLET`.
3. Loads compiler-produced ABI and bytecode artifacts generated from this repository's Solidity sources during the Pages build.
4. Prepares six contract deployments in the reviewed order, followed by nine one-time wiring transactions.
5. Requests one transaction only after the owner presses the step button. OKX must approve each transaction.
6. Waits for a Sepolia receipt and records public transaction hashes and deployed addresses in this browser tab's session storage.

## Fixed deployment parameters

- Token: AUREON (AUC), 18 decimals, fixed supply of 100,000,000.
- Personal allocation: 100,000 AUC to the configured founder wallet.
- Treasury reserve: 99,900,000 AUC to the deployed Treasury Vault.
- Initial segment budgets remain unconfigured; no reserve tokens are released to segment contracts.
- No stake ingress, deposits, withdrawals, or real payouts are enabled by this sequence.

## Safety boundaries

- The console never asks for a seed phrase, private key, password, or OTP.
- Connecting the wallet does not submit a transaction.
- Every transaction is a separate, explicit button action and a separate OKX approval.
- The console checks the connected account and chain again immediately before each send.
- A submitted transaction is not treated as complete until a successful Sepolia receipt is read.
- Progress storage contains only public addresses, hashes, and step status; it contains no signing credentials.
- Clearing local progress does not undo blockchain transactions.
- Do not configure segment budgets or release Vault reserves after deployment. Those functions require additional reviewed claim, accounting, and release paths.
- Sepolia is a test network. This deployment is not a production launch and does not establish a real-market value for AUC.

## Build

The Pages workflow installs the root Hardhat dependencies, compiles the Solidity contracts, exports the compiler artifacts into `deployment-console/public/deployment-artifacts/`, and then builds this Vite app.

For a local build:

```sh
npm install --no-audit --no-fund
npx hardhat compile
npm run export:deployment-artifacts
npm --prefix deployment-console install --no-audit --no-fund
npm --prefix deployment-console test
npm --prefix deployment-console run build
```

Never put a private key or recovery phrase in an environment file. The founder address is public information and must be confirmed independently in OKX before use.
