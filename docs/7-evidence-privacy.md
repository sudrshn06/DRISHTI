# Evidence privacy and release checks

## Default operation

Leave external processing disabled for real evidence pending documented approval. With no approval or budget, inspection continues using local OCR, deterministic evaluation and officer review. Existing stored audit records remain available server-side. No additional officer confirmation is requested for individual photographs. An authorization applies to the entire configured instance. Separate deployments if only some evidence classes may be transferred.

## Before enabling external processing

1. The department owner must record the permitted purpose, provider, model, evidence categories, geographic processing and storage locations, retention and deletion terms, training restrictions, subprocessors, incident contacts, review date and revocation procedure. Verify the agreement and applicable notice requirements. Record the decision outside the application.
2. Confirm that complete visible label pixels may leave the deployment. Metadata removal cannot obscure faces, addresses, reflections or text captured in the photograph. Exclude incidental personal information during framing. Keep external processing off where this cannot be assured.
3. Configure a provider-side project quota and spend alerts. In protected backend configuration supply a dedicated key, set `GEMINI_ENABLED=true`, `GEMINI_PROCESSING_APPROVED=true` and a positive integer `GEMINI_DAILY_REQUEST_LIMIT`. Restart all workers. The allowance counts attempts, including refusals and timeouts, per UTC day. Production uses the shared PostgreSQL budget. Development uses a per-process counter that resets on restart. Keep upstream project limits across databases and key rotations. No setting or key is needed in the browser.
4. Validate with approved synthetic images. Verify that only the derivative and allowed context cross the boundary. Review failure codes and disagreement rates without copying prompts, responses, credentials or evidence into logs. Treat label instructions as untrusted text. An observation never authorizes a legal decision.
5. On expiry or revocation, disable approval, restart all workers, revoke the provider credential and confirm no subsequent traffic. Handle previously transferred material according to the agreement. The switch cannot recall requests already sent.

## Data custody

| Record | Operational purpose | Responsible control |
|---|---|---|
| Officer account and attribution | Access, corrections and accountability | Restrict roster access and review departures |
| Original capture, hash, OCR evidence and audit | Traceability, verification and review | Preserve original bytes, source orientation and coordinates. Limit access to authorized staff |
| Provider derivative | Optional contextual observations | In-memory only. No local derivative archive. Verify remote handling separately |
| Drafts, device photos and downloaded reports or ZIPs | Session recovery and officer-controlled handoff | Use managed encrypted devices, restricted export destinations and approved cleanup |
| Database, object store, backups and logs | Integrity, recovery and operational diagnosis | Verify encryption, key ownership, restricted access, restore tests and rotation records |

## Retention and holds

The records owner must approve a retention trigger, period, archive location and disposal authority for each category before real-data use. Record hold identifiers, scope, responsible officer and release authorization. Suspend disposal of all affected copies while a hold applies. Never remove the only pending photograph. Preserve immutable finalized records and associated evidence together. At authorized disposition, reconcile linked storage, database, devices, exports, provider copies and backup expiry. Record approvals and verify completion, including hold checks after restoration. This procedure introduces no automatic deletion, archival, encryption enforcement or legal-hold service.
