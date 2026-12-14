export const SEPOLIA_CHAIN = "eip155:11155111";
export const FOUNDER_ADDRESS = "0xe911afbf2f2364b7c5038c2b7f0c213af47fb345";

export function inspectWalletSession(session, expectedAddress = FOUNDER_ADDRESS) {
  const namespace = session?.namespaces?.eip155;
  const accounts = Array.isArray(namespace?.accounts) ? namespace.accounts : [];
  const chains = Array.isArray(namespace?.chains) ? namespace.chains : [];

  // If the SDK reports an explicit chain list, it must agree with the CAIP-10 account.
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
  if (address.toLowerCase() !== expectedAddress.toLowerCase()) {
    return { status: "wrong-wallet", address, chain: SEPOLIA_CHAIN };
  }
  return { status: "verified", address, chain: SEPOLIA_CHAIN };
}
