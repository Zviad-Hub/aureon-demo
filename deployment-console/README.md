# AUREON Deployment Console

A separate, connection-only OKX wallet verification interface. It is not part of the live game.

## Configure the founder wallet

Copy `.env.example` to `.env` and set `VITE_AUC_FOUNDER_WALLET` to the founder's separately confirmed personal EVM address. Do not use the shared Sepolia DEMO treasury address. Until this is configured, the console intentionally disables wallet connection.

## Run locally

```sh
npm install
npm run dev
```

## Build

```sh
npm run build
```

The console requests only the EVM Sepolia namespace (`eip155:11155111`). It checks the returned account against the founder wallet address configured in `src/main.js`.

**Safety boundary:** this first stage does not call `openModalAndSign`, `request`, `eth_sendTransaction`, token approvals, or deployment methods. It cannot send transactions. Do not add transaction capabilities until the owner has successfully tested the Social Login wallet, address, network, rejection, disconnect, and reconnect behavior.

OKX UI SDK: `@okxconnect/ui@1.9.1`. The OKX guide currently states that App Wallet mobile integration requires OKX App 6.90.1 or later. Compatibility with a specific Social Login account/device must be confirmed by the connection test; it is not assumed.
