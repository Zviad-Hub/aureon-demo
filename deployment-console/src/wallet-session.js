export const SEPOLIA_CHAIN = "eip155:11155111";

// Never default the real founder allocation/owner to the old shared DEMO treasury.
// Supply the founder's separately confirmed personal wallet at build time.
export const FOUNDER_ADDRESS = (import.meta.env?.VITE_AUC_FOUNDER_WALLET || "0x0ddb3f8f38c4313e87bdf18df2dd65b69e1336fc").trim();

export function inspectWalletSession(session, expectedAddress = FOUNDER_ADDRESS) {
  const namespace = session?.namespaces?.eip155;
  const accounts = Array.isArray(namespace?.accounts) ? namespace.accounts : [];
  const chains = Array.isArray(namespace?.chains) ? namespace.chains : [];

  if (chains.length && !chains.includes(SEPOLIA_CHAIN)) {
    return { status: "wrong-network", address: "", chain: chains.join(", ") };
  }

  const sepAccounts = accounts.filter((account) => typeof account === "string" && account.startsWith(SEPOLIA_CHAIN + ":"));
  if (sepAccounts.length > 1) {
    return { status: "multiple-accounts", address: "", chain: SEPOLIA_CHAIN };
  }
  const sepAccount = sepAccounts[0];
  if (!sepAccount) {
    return { status: "missing-account", address: "", chain: chains.join(", ") || "Not reported" };
  }

  const address = sepAccount.slice((SEPOLIA_CHAIN + ":").length);
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return { status: "invalid-address", address, chain: SEPOLIA_CHAIN };
  }

  // Allow a harmless connection test before the founder chooses/configures the new wallet.
  // This state proves only that an address was read; it is never deployment authorization.
  if (!expectedAddress) {
    return { status: "address-read-only", address, chain: SEPOLIA_CHAIN };
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(expectedAddress)) {
    return { status: "founder-wallet-not-configured", address, chain: SEPOLIA_CHAIN };
  }
  if (address.toLowerCase() !== expectedAddress.toLowerCase()) {
    return { status: "wrong-wallet", address, chain: SEPOLIA_CHAIN };
  }
  return { status: "verified", address, chain: SEPOLIA_CHAIN };
}
