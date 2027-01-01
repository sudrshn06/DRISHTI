# DRISHTI Backup & Restore Operations Manual

## 1. What Must Be Backed Up
1. **PostgreSQL Database (`drishti`)**: Stores users, inspection metadata, captures metadata, report snapshots, and compliance results.
2. **MinIO Object Storage (`drishti-captures`)**: Stores original, immutable image files (evidence objects) using extension-neutral deterministic keys.

---

## 2. Protected recovery

Use the [paired recovery procedure](../../docs/10-audit-recovery.md) for the database, security events and original evidence. Do not write unencrypted dumps to the repository or restore over an active installation.

## 3. Integrity verification

* [ ] **Row Count Match**: Compare row counts in `users`, `inspections`, `captures`, `security_events`, and `report_snapshots` tables between live and restored databases.
* [ ] **Key Presence & Byte Identity**: Retrieve all restored evidence objects from MinIO and check that sizes match original sizes.
* [ ] **Cryptographic Hash Matching**: Calculate the SHA-256 hash of restored bytes and verify that it matches the `image_sha256` value stored in the database.
* [ ] **Tamper Detection (Negative Test)**: Append `\x00` to an isolated test copy of a restored evidence object. Recompute SHA-256 and confirm that a hash mismatch is successfully triggered.
