# AUREON Treasury Governance and Multisignature Design

Status: **ARCHITECTURE PREPARATION — THRESHOLD AND SIGNER ROSTER NOT FINALIZED; NO MULTISIG DEPLOYED**

## 1. Objective

The AUREON token and Treasury Vault must not rely on one ordinary wallet key for high-impact treasury operations. Founder custody, day-to-day administration, emergency pause and recovery approval are separate security concerns.

The user's prior direction has considered three admin-wallet confirmations and also a two-signature path for founder/legal emergency situations. Those statements do not yet define a complete signer roster, threshold, role separation or recovery process. This document preserves the direction without silently choosing a threshold.

## 2. Recommended architecture

- Use a reputable, audited Safe-style multisignature wallet as the owner of the Treasury Vault and segment administration.
- Do not write a custom multisig contract for AUREON.
- Keep founder personal allocation at the founder's personal OKX address; do not send it to the treasury multisig unless separately approved.
- Treasury Vault ownership should be transferred only after the multisig is deployed, tested and its exact address/owners/threshold independently verified.
- Separate the ability to pause from the ability to resume.
- Use a timelock for high-impact recovery and treasury policy changes.
- Keep backend signing keys separate from multisig owner keys; use scoped keys and rotation, not the founder wallet in a server.

## 3. Threshold policy to resolve before implementation

The final policy must specify:
- number of independent signers;
- required threshold for ordinary Vault requests and configuration;
- required threshold for ownership transfer and recovery/resume;
- emergency pause threshold (should be fast, and pause-only);
- whether the founder has a veto or proposer role;
- whether legal counsel is a signer, reviewer, or external approver;
- signer replacement, lost-device, compromise and deadlock procedures;
- transaction delay and cancellation window;
- geographic/device separation and secure backup practices.

A threshold must be expressed as M-of-N, with named roles and independent control. “Three confirmations” is ambiguous unless it states whether all three of three, two of three, or another threshold is required.

## 4. Candidate policy for review (not activated)

A reasonable starting point to evaluate is:
- 2-of-3 independent signers for routine treasury administration;
- pause-only authority for a designated emergency responder, with no ability to transfer or resume;
- a higher threshold and timelock for ownership changes, recovery/resume and any change to financial controls.

This is a design candidate only. It is not a record of the founder's final approval. It may be replaced by 3-of-3 or another threshold after a threat-model review and practical recovery analysis. A 3-of-3 policy increases resistance to one compromised signer but also creates a serious availability/deadlock risk if one signer is unavailable.

## 5. Operational controls

- No seed phrase, private key, wallet password or OTP may be sent to ChatGPT, GitHub, Supabase or a browser app.
- Verify every signer address independently on the device used to approve.
- Confirm chain, destination, calldata, token amount and expected post-state before signing.
- Test rejected transactions, wrong chain, wrong account, unavailable signer, compromised signer, owner handover and recovery on Sepolia first.
- Use a hardware-backed or provider-supported secure signing method where available.
- Keep transaction proposals and execution receipts in an append-only audit log.
- No transaction is automatically signed or executed by this project workflow.

## 6. Integration order

1. Select the audited multisig product and exact version/deployment.
2. Define M-of-N thresholds and signer roles.
3. Deploy on Sepolia only after exact addresses and owners are verified.
4. Test multisig proposal, confirmation, rejection, cancellation, execution, threshold changes and owner replacement.
5. Transfer Vault ownership using the existing two-step ownership handover; verify the multisig accepts ownership.
6. Verify old owner cannot act after handover.
7. Implement pause/recovery roles and delay, then test all incident cases.
8. Obtain independent review before any real-value use.

## 7. Explicitly out of scope

This specification does not create a wallet, choose real signer addresses, deploy a multisig, change Vault ownership, sign transactions or authorize token transfers.