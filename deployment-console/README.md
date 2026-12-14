# AUREON Deployment Console

A separate, connection-only OKX wallet verification interface. It is not part of the live game and cannot send transactions.

## Connection test (read-only)

1. Open the console in a browser where OKX Wallet is available.
2. Connect the intended new OKX wallet account.
3. Select Ethereum Sepolia (chain ID `11155111`) in OKX.
4. The console reads the connected EVM address and chain only.
5. Compare the displayed address with the address shown inside OKX. A read-only match is not a signature and is not deployment authorization.

The console permits this harmless address/network inspection before the founder address is configured. This is intentional: the first test must establish that the Social Login wallet, device, and Sepolia connection work before the address is pinned as the founder wallet.

## Configure the founder wallet (after the read-only check)

Copy `.env.example` to `.env` and set `VITE_AUC_FOUNDER_WALLET` to the founder's independently reconfirmed personal EVM address. Do not use the old shared Sepolia DEMO treasury address. The configured address is public information; never put a seed phrase, private key, password, or OTP in this file.

## Run locally

```sh
npm ci
npm run dev
```

## Build

```sh
npm run build
```

The console requests only the EVM Sepolia namespace (`eip155:11155111`). It checks the returned account against the configured founder address when one is present.

**Safety boundary:** this connection-only stage does not call `openModalAndSign`, `request`, `eth_sendTransaction`, token approvals, or deployment methods. It cannot sign or send transactions. Connecting a wallet is not authorization to deploy. Do not add transaction capabilities until the owner has successfully tested the Social Login wallet, address, network, rejection, disconnect, and reconnect behavior.

OKX UI SDK: `@okxconnect/ui@1.9.1`. The OKX guide currently states that App Wallet mobile integration requires OKX App 6.90.1 or later. Compatibility with a specific Social Login account/device must be confirmed by the connection test; it is not assumed.
