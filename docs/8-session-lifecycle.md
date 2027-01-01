# Session lifecycle and officer recovery

## Upgrade

1. Before rollout, have each officer upload waiting photographs under the old version and secure any outstanding notes. Check shared devices and offline tabs. Older photographs and drafts have no trustworthy owner field. They are left intact and excluded from automatic recovery. If any remain, preserve the browser profile and use supervised recovery under the previous client with verified identity and inspection ownership. Do not clear site data or assign old photos to the next person who signs in.
2. Back up PostgreSQL. Drain old workers and run `alembic upgrade head` from the backend release environment before serving new traffic. Revision `20261230_session_lifecycle` adds an account session version, a PostgreSQL trigger for password changes and disablement, and a revocation table holding token IDs and expiry only. No inspection rows change. Deploy backend and frontend together. Avoid mixed versions. A rollback requires retiring old signing material to avoid reviving previously invalidated tokens.
3. Require a fresh sign-in. New and reset passwords share the enrollment policy. Existing password hashes remain unchanged. Use unique long passphrases. The small common-password screen is not a breached-password service.
4. Configure approved HTTPS API and portal destinations in the release build. A relative API path uses the current origin. An empty API setting derives the host on port 8000. Prefer a fixed approved API origin for tighter production CSP. Apply HTTPS, frame restrictions and institutional MFA at the trusted ingress, starting with administrators. Restrict direct API access so it cannot bypass that ingress. Verify the actual MFA challenge, offboarding, recovery and proxy controls before a real-data rollout. DRISHTI does not implement or attest to institutional MFA.

## Sign-in, expiry and field work

The backend validates signed tokens for the DRISHTI API issuer and portal audience, checks current database permissions and rejects revoked sessions. Lifetime defaults to 60 minutes and is configurable from 1 to 1440 minutes. No silent renewal occurs. The tab stores a bearer token for reload and camera return. Same-origin scripts can read it. Never share an unlocked browser profile. Device encryption, screen locks and managed browser profiles remain necessary.

Sign out explicitly before handing over a device. Online logout revokes the individual token. Expired revocation rows are removed at subsequent logout. If the service cannot be reached, the tab clears access locally and server revocation is unconfirmed. Closing a tab does not revoke the token. Use the operator procedure below for a lost or untrusted device. Revocation affects subsequent requests and does not cancel already authorized operations. Offline tabs cannot discover server revocation until they reconnect or the token expires.

A network error alone does not end the session. An authenticated 401 ends it. A forbidden operation preserves the session unless the current-user check itself rejects access. After signing in again, open the same inspection in History to recover queued photos in the same browser profile. IndexedDB entries are scoped by officer, inspection and view. Never expire or delete the only unsent photograph automatically. Confirm upload before device cleanup. If the device reports that durable storage failed, keep the original photo separately and retry before leaving. Site-data deletion can destroy unsent material.

Officer notes are scoped to officer and inspection. They are available for 24 hours after editing. Expired notes are removed on the next authorized case opening. This is a recovery window, not guaranteed secure erasure. The read-only summary is regenerated from the authorized record. Browser storage is not an encrypted multi-user vault.

## Lost device, offboarding and verified recovery

Use a trusted operations terminal and the release database. Authenticate the operator through institutional MFA. Independently verify the officer against the authoritative staff roster and a registered contact channel. Require supervisor approval, especially for administrator accounts. Record the request, approver, operator, target account ID, time and outcome in the restricted incident system. Never record passwords or bearer tokens.

For lost devices revoke all sessions promptly. For offboarding also disable the account through authorized account administration. Revocation alone permits a new login.

```sh
python -m app.recover_account ACCOUNT_UUID
```

For an approved reset use the same identity checks and a private interactive terminal. Have the verified officer enter a unique new passphrase privately. No passphrase is accepted on the command line.

```sh
python -m app.recover_account ACCOUNT_UUID --reset-password
```

Both operations invalidate prior sessions. Neither changes the role or reactivates an inactive account. Verify that the previous session is rejected and the officer can sign in only when authorized. Notify the registered contact and close the incident. Use the institutional recovery process for MFA factors.
