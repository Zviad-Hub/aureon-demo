// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev TEST ONLY. Deliberately upgradeable proxy used to demonstrate why EXTCODEHASH
///      of a proxy does not pin the delegated implementation.
contract TestOnlyUpgradeableAdapterProxy {
    bytes32 private constant IMPLEMENTATION_SLOT =
        keccak256("aureon.test.only.adapter.proxy.implementation");

    constructor(address implementation_) {
        require(implementation_.code.length != 0, "implementation has no code");
        bytes32 slot = IMPLEMENTATION_SLOT;
        assembly ("memory-safe") {
            sstore(slot, implementation_)
        }
    }

    function upgradeTo(address implementation_) external {
        require(implementation_.code.length != 0, "implementation has no code");
        bytes32 slot = IMPLEMENTATION_SLOT;
        assembly ("memory-safe") {
            sstore(slot, implementation_)
        }
    }

    fallback() external payable {
        bytes32 slot = IMPLEMENTATION_SLOT;
        assembly ("memory-safe") {
            let implementation_ := sload(slot)
            calldatacopy(0, 0, calldatasize())
            let success := delegatecall(gas(), implementation_, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            switch success
            case 0 { revert(0, returndatasize()) }
            default { return(0, returndatasize()) }
        }
    }
}
