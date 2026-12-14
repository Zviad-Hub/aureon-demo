// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Test-only Vault identity and caller. NEVER deploy.
contract MockAureonVaultForReserve {
    mapping(uint8 => address) private recipients;
    address public token;
    bool public tokenConfigured;

    constructor(address reserve) { recipients[1] = reserve; }
    function segmentRecipient(uint8 segment) external view returns (address) { return recipients[segment]; }
    function setToken(address tokenAddress) external { token = tokenAddress; tokenConfigured = true; }
    function record(address reserve, bytes32 claimId, bytes32 playerRef, address wallet, uint256 amount, bytes32 roundId, bytes32 rulesVersion) external {
        (bool ok, bytes memory data) = reserve.call(abi.encodeWithSignature(
            "recordFundedClaim(bytes32,bytes32,address,uint256,bytes32,bytes32)",
            claimId, playerRef, wallet, amount, roundId, rulesVersion
        ));
        if (!ok) assembly { revert(add(data, 32), mload(data)) }
    }
}
