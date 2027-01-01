# Pilot security decisions

## Identity and continuity

Keep explicit sign-in after expiry. There is no refresh token or extension of revoked access. On page return or reconnect the portal checks the current account, discards stale responses and refreshes the cached profile only for the same subject. Connectivity failures leave existing [offline recovery](8-session-lifecycle.md) in place until expiry. A disconnected tab cannot discover a revocation until it contacts the server. Measure interruption frequency, device handovers and revocation delay before proposing renewal.

From backend run `python -m benchmark.password_policy` on each representative worker class with synthetic inputs. Record latency, concurrency and memory headroom. Each current Argon2id operation uses 64 MiB, two passes and one lane. A policy mismatch indicates different parameters, not necessarily weaker protection. Review before any change. Keep credential updates under operator control using the existing recovery process. Do not grant the API password updates or silently reset sessions on login.

## API inventory

Production public operations are GET /api/health (service and database availability) and POST /api/auth/login. Restrict health access at ingress if required by the hosting policy. Interactive API docs and OpenAPI are disabled in production. The active capture plan now requires a bearer token. Older clients must sign in first.

Authenticated operations include profile, logout, dashboard, OCR, capture plan, inspection history and legal help. Inspection-specific actions also require ownership or administrator access. Enrollment, account listing, account creation and legal corpus reindex require administrator privileges. Review new routes against the inventory test before release. CORS preflight does not grant access to an operation.

## Legal help release

The help-v1 checksum in rag_ingestion_service.py identifies the existing 12 source entries. It establishes content identity only. It does not certify legal accuracy or substitute for institutional approval. Before promotion require the regulatory reviewer to check every source, date, domain and provision against its authoritative publication. Record the reviewer, approval date, change ticket, version, digest and rollback release outside the application. Require code-owner review of both the corpus and digest. Do not update the digest merely to pass a failing test.

For an approved change assign a new unique version (at most 48 characters) and compute the SHA-256 using corpus_digest over the reviewed source entries. Drain older workers before replacing the release. Startup verifies the bundled digest before seeding and checks stored rows before commit. Administrator reindex records the version in the audit revision. Both help endpoints verify the rows used for responses. On mismatch preserve a restricted copy for investigation before restarting or reindexing. Confirm the approved version, reindex and retest. Do not run mixed corpus versions. These controls do not change deterministic inspection rules.
