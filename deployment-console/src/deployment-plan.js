export const AUC_DEPLOYMENT_PLAN = Object.freeze({
  network: Object.freeze({ name: "Ethereum Sepolia", chainId: 11155111 }),
  token: Object.freeze({
    name: "AUREON",
    symbol: "AUC",
    decimals: 18,
    totalSupply: "100000000",
    personalAllocation: "100000",
    lockedVaultReserve: "99900000"
  }),
  deploymentOrder: Object.freeze([
    "AureonGameTreasury",
    "AureonPlayerProtectionReserve",
    "AureonJackpotTreasury",
    "AureonCompanyTreasury",
    "AureonTreasuryVault",
    "AureonToken"
  ]),
  postDeploymentWiring: Object.freeze([
    "Vault.configureToken(token)",
    "GameTreasury.configureVault(vault)",
    "GameTreasury.configureToken(token)",
    "PlayerProtection.configureVault(vault)",
    "PlayerProtection.configureToken(token)",
    "JackpotTreasury.configureVault(vault)",
    "JackpotTreasury.configureToken(token)",
    "CompanyTreasury.configureVault(vault)",
    "CompanyTreasury.configureToken(token)"
  ]),
  initialReservePolicy: Object.freeze([
    "Do not configure segment budgets",
    "Do not release reserve tokens to segments",
    "Do not configure stake ingress",
    "Do not enable deposits or withdrawals"
  ])
});
