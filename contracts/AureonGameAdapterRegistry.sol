// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IAureonGameAdapter} from "./interfaces/IAureonGameAdapter.sol";

/// @notice Append-only registry of version-pinned game evaluators.
/// @dev Registration is not an audit or approval of game economics. The registry pins the
///      adapter address, runtime code hash and declared identity, but DOES NOT prove that an
///      adapter is not a proxy. A proxy can keep the same runtime code hash while its delegated
///      implementation changes. Non-proxy status and immutable dependencies are release-gate
///      requirements that must be independently verified before any production registration.
contract AureonGameAdapterRegistry is Ownable {
    struct VersionRecord {
        address adapter;
        bytes32 adapterCodeHash;
        bytes32 rulesHash;
        bytes32 configurationHash;
        uint32 version;
    }

    mapping(bytes32 => uint32) public latestVersion;
    mapping(bytes32 => mapping(uint32 => VersionRecord)) private versions;

    error InvalidAdapter();
    error InvalidIdentity();
    error VersionNotIncreasing(uint32 latest, uint32 supplied);
    error VersionNotRegistered();
    error AdapterCodeChanged();
    error AdapterIdentityChanged();

    event AdapterVersionRegistered(
        bytes32 indexed gameId,
        uint32 indexed version,
        address indexed adapter,
        bytes32 adapterCodeHash,
        bytes32 rulesHash,
        bytes32 configurationHash
    );

    constructor(address initialOwner) Ownable(initialOwner) {
        if (initialOwner == address(0)) revert InvalidAdapter();
    }

    /// @notice Registers a new immutable version. Existing records can never be replaced or removed.
    function registerAdapter(address adapter) external onlyOwner returns (bytes32 id, uint32 version) {
        if (adapter == address(0) || adapter.code.length == 0) revert InvalidAdapter();

        IAureonGameAdapter candidate = IAureonGameAdapter(adapter);
        try candidate.gameId() returns (bytes32 value) { id = value; }
        catch { revert InvalidAdapter(); }
        try candidate.gameVersion() returns (uint32 value) { version = value; }
        catch { revert InvalidAdapter(); }

        bytes32 rules;
        bytes32 config;
        try candidate.rulesHash() returns (bytes32 value) { rules = value; }
        catch { revert InvalidAdapter(); }
        try candidate.configurationHash() returns (bytes32 value) { config = value; }
        catch { revert InvalidAdapter(); }

        if (id == bytes32(0) || version == 0 || rules == bytes32(0) || config == bytes32(0)) {
            revert InvalidIdentity();
        }

        uint32 latest = latestVersion[id];
        if (version <= latest) revert VersionNotIncreasing(latest, version);

        bytes32 codeHash;
        assembly ("memory-safe") {
            codeHash := extcodehash(adapter)
        }
        versions[id][version] = VersionRecord({
            adapter: adapter,
            adapterCodeHash: codeHash,
            rulesHash: rules,
            configurationHash: config,
            version: version
        });
        latestVersion[id] = version;

        emit AdapterVersionRegistered(id, version, adapter, codeHash, rules, config);
    }

    /// @notice Resolves a pinned version and verifies its deployed code and declared identity.
    function resolve(bytes32 gameId_, uint32 version)
        external
        view
        returns (VersionRecord memory record)
    {
        record = versions[gameId_][version];
        if (record.adapter == address(0)) revert VersionNotRegistered();

        bytes32 currentCodeHash;
        address adapter = record.adapter;
        assembly ("memory-safe") {
            currentCodeHash := extcodehash(adapter)
        }
        if (currentCodeHash != record.adapterCodeHash) revert AdapterCodeChanged();

        IAureonGameAdapter candidate = IAureonGameAdapter(adapter);
        try candidate.gameId() returns (bytes32 value) {
            if (value != gameId_) revert AdapterIdentityChanged();
        } catch { revert AdapterIdentityChanged(); }
        try candidate.gameVersion() returns (uint32 value) {
            if (value != version) revert AdapterIdentityChanged();
        } catch { revert AdapterIdentityChanged(); }
        try candidate.rulesHash() returns (bytes32 value) {
            if (value != record.rulesHash) revert AdapterIdentityChanged();
        } catch { revert AdapterIdentityChanged(); }
        try candidate.configurationHash() returns (bytes32 value) {
            if (value != record.configurationHash) revert AdapterIdentityChanged();
        } catch { revert AdapterIdentityChanged(); }
    }

    function getVersion(bytes32 gameId_, uint32 version)
        external
        view
        returns (VersionRecord memory)
    {
        VersionRecord memory record = versions[gameId_][version];
        if (record.adapter == address(0)) revert VersionNotRegistered();
        return record;
    }
}
