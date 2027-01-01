# DRISHTI — System Architecture

## 1. Architecture summary

DRISHTI is a React single-page application backed by a FastAPI service, PostgreSQL persistence, and MinIO object storage. Capture analysis combines OpenCV image checks, PaddleOCR, optional Gemini contextual vision, controlled hybrid reconciliation, applicability/evidence-sufficiency evaluation, and deterministic regulatory rules. Final conclusions remain officer-controlled.

```text
Desktop / mobile browser
        │ HTTPS/HTTP + bearer JWT
        ▼
React portal ─────────────── IndexedDB pending-capture queue
        │ REST /api
        ▼
FastAPI
  ├─ Authentication and ownership authorization
  ├─ Capture validation and OpenCV image quality
  ├─ PaddleOCR (sole OCR engine)
  ├─ Gemini contextual vision (optional, advisory)
  ├─ Hybrid evidence reconciliation
  ├─ Applicability and evidence sufficiency
  ├─ Deterministic Legal Metrology / scoped FSSAI rules
  ├─ Officer review, corrections, lifecycle control
  ├─ Grounded legal-provision retrieval
  └─ PDF, DOCX, and evidence-package reporting
        │                         │
        ▼                         ▼
PostgreSQL                    MinIO
inspection state, users,      original capture objects
audit/report snapshots,
approved legal corpus
```

## 2. End-to-end capture transaction

For each submitted capture, the backend performs the implemented pipeline in this order:

1. Authenticate and authorize the officer against the inspection.
2. Validate the upload and decode the image.
3. Calculate integrity metadata, including SHA-256.
4. Run image-quality evaluation.
5. Run PaddleOCR and retain text, confidence, and coordinates.
6. Store the original object in MinIO.
7. Extract normalized declaration candidates.
8. Only after deployment approval, enablement and budget checks, send a metadata-minimized derivative to Gemini.
9. Validate provider JSON locally and reconcile grounded evidence.
10. Aggregate candidates across captures.
11. Evaluate applicability, evidence sufficiency, deterministic rules, and clarifications.
12. Commit the capture database record and updated inspection state together.
13. If database persistence fails, remove the newly stored object so storage and inspection state do not diverge.

The image bytes, not previously stored OCR text, are the input to contextual vision. Provider failures are recorded explicitly; they do not create fabricated candidates or trigger an alternate OCR engine/provider/model.

## 3. Frontend

### Technology and structure

- React 19 and React Router
- Vite build tooling
- Tailwind CSS and project-level portal styles
- Axios for API calls
- Recharts for implemented dashboard visualization
- Lucide React icons

Primary source areas:

```text
frontend/src/
├── App.jsx                    # Authenticated shell and primary navigation
├── components/
│   ├── auth/                  # Sign-in and admin-only inspector enrollment
│   ├── inspection/            # Capture, package information, workflow UI
│   └── ocr/                   # Evidence image and OCR presentation
├── pages/
│   ├── Dashboard.jsx
│   ├── MultiViewInspection.jsx
│   ├── PrepareCase.jsx
│   ├── InspectionHistory.jsx
│   └── RuleLibrary.jsx
└── services/
    ├── api.js                 # Dynamic API origin and authenticated requests
    ├── pendingCaptureStore.js # IndexedDB durable device queue
    └── sessionState.js        # Resumable workspace/inspection state
```

The default API base is derived from the browser page hostname and backend port. The frontend never receives MinIO credentials or raw object-store URLs; it loads stored images from the authenticated inspection capture endpoint.

### Mobile capture durability

The capture input requests the environment-facing camera where supported. A selected photograph is written to IndexedDB and considered durably stored only after the IndexedDB transaction completes. Upload retries operate from that durable local record. Navigation warnings are limited to a photograph that has not yet been durably stored on the device.

Active workspace and inspection identifiers are restored across ordinary camera/browser suspension. Server state remains the authority after reconnect.

## 4. Backend

### Technology and layers

- FastAPI and Pydantic for the HTTP boundary and validation
- SQLAlchemy 2 and Alembic for PostgreSQL persistence and migrations
- Service modules for OCR, quality, contextual vision, reconciliation, rules, review, storage, retrieval, and reports
- JWT authentication and Argon2id password hashing

```text
backend/app/
├── api/routes/       # HTTP routing and authorization boundary
├── core/             # Configuration, security, CORS, shared setup
├── models/           # SQLAlchemy models
├── schemas/          # API, domain, report, and provider schemas
├── services/         # Pipeline and reporting services
└── main.py           # FastAPI application composition
```

### Implemented API groups

| Area | Implemented routes |
|---|---|
| Health | `GET /api/health` |
| Authentication | Login, current user, administrator-only inspector enrollment and user management |
| OCR diagnostic | `POST /api/ocr/analyze` |
| Inspections | list, create, detail, context update, capture, workflow, clarifications |
| Officer review | package-information review and declaration corrections |
| Lifecycle | finalize inspection |
| Images | authenticated `GET /api/inspections/{inspection_id}/captures/{capture_id}/image` |
| Reports | structured report, PDF, DOCX, evidence package |
| Dashboard | `GET /api/dashboard` |
| Legal help | rule list, grounded explanation, Admin corpus reindex |

This list describes route families, not a separate public integration contract. The FastAPI-generated API documentation is the source for exact request and response schemas.

## 5. Image validation, quality, and OCR

### Upload and workload controls

Both image endpoints enforce a default 10 MiB file ceiling (`MAX_UPLOAD_SIZE_MB`, configurable from 1 through 32). A 64 KiB allowance covers multipart framing and fields. Other write requests have a 64 KiB total limit. The server checks declared length and counts incoming bytes with a 60-second body deadline. The deadline does not interrupt inference. Four image requests can be in progress per worker, including requests receiving data.

Only single-frame JPEG and PNG files are accepted. Missing or generic MIME metadata is resolved from the image signature. Explicit mismatches are rejected. Header dimensions are checked before raster decoding and again afterwards. The maximum is 20 million pixels and 16,384 pixels per side. Original bytes remain the evidence source.

One authenticated scan at a time per process may decode, run OCR and finish capture processing. Busy requests receive 503 with a five-second retry hint. A result over `MAX_OCR_LINES` (default 512) or 65,536 text characters is rejected before further extraction, storage or provider use. No partial evidence is accepted. This ceiling bounds downstream work, not the time spent inside the OCR model.

Sliding 60-second windows default to 10 scans per authenticated user across both routes, 20 sign-in attempts per client IP and five authorized enrollment attempts per client IP shared across POST /api/auth/register (inspector only) and POST /api/auth/users (administrator-selected role). Configure `OCR_REQUESTS_PER_MINUTE`, `LOGIN_REQUESTS_PER_MINUTE` and `REGISTRATION_REQUESTS_PER_MINUTE`. An exhausted quota returns 429 with a 60-second retry hint. Windows are in memory and restart with each worker. Multiple workers or replicas require shared edge controls for a deployment-wide limit. Configure the ASGI server to trust forwarding headers only from known proxies.

Set `APP_ENV=production` in deployment. This mode disables SQL debugging and refuses empty, short or shipped example JWT signing keys. Use a private random signing key of at least 32 bytes. SQL bind parameters are hidden in all modes. Bearer tokens require an issuer, audience, subject, token ID, session version, issue time and expiry. See [session lifecycle and recovery](8-session-lifecycle.md) before upgrading.

The upload path validates accepted content, file size, image decoding, dimensions, and integrity. OpenCV produces quality observations used to reject unusable content or require review where image conditions undermine reliable extraction.

PaddleOCR is the sole OCR engine. Its output includes recognized text, confidence, and coordinates tied to the source capture. Empty or low-confidence OCR is represented explicitly; DRISHTI does not silently invoke Tesseract, EasyOCR, a cloud OCR service, or hidden text reconstruction.

OpenCV and OCR observations support evidence handling. They do not independently determine legal compliance.

The v2 preprocessing policy uses an isolated image copy up to 1800 pixels on the longest side. Recognition polygons are mapped back to source coordinates. Detection-only polygons are accepted for legacy output only when the counts match. Invalid or unaligned observations cannot supply evidence.

An empty result or at least half the lines below 0.80 confidence triggers at most one additional PaddleOCR pass. Dark or low-contrast images receive local contrast enhancement. Other images receive mild sharpening. If the first pass has usable lines, the second can improve weak scores only for matching text with at least 70% polygon intersection over union. It cannot replace a different reading. If the first pass is empty, aligned recovery observations can be used. These thresholds are operational safeguards pending annotated benchmarking.

### Surface and declaration review

Front and back remain required. Sides, ends, seams, wraparound labels, inserts, tags and individual components are optional. Repeated photographs retain distinct capture IDs. The viewer uses capture IDs to pair each saved image with its overlay. Identical file hashes across views prompt review but cannot establish whether two different photographs show the same panel.

For new captures, each sufficiently large OCR quadrilateral is sampled in source coordinates. The lowest 95th–5th percentile grayscale span across a declaration's measured regions is recorded with its endpoints. A span below 24 on the 0–255 scale prompts manual review. Uniform areas and sparse print can also trigger this heuristic. It does not measure physical type size, prove glare or establish a legal violation. Existing stored assessments need no migration. Completing the photo checklist never enables absence evaluation for this plan.

## 6. Contextual vision and structured output

`GeminiPackageReader` uses the Google `generateContent` endpoint with the configured Gemini model. It sends a newly encoded JPEG or PNG, the validated package side, a controlled prompt and a shallow Gemini-facing response schema. Inspection and capture identifiers, the original hash and officer identity stay local. Returned JSON is then validated through the stricter local Pydantic models.

The provider may observe fields such as brand, product, quantity, price, responsible-party text, dates, consumer care, ingredients, allergens, FSSAI licence, nutrition, and veg/non-veg mark. An observation is not automatically authoritative.

Provider statuses cover disabled configuration, missing credentials, timeout, quota, invalid response, and HTTP/provider failure. The key and base64 image data are never exposed through client output or diagnostic logs.

The adapter decodes the immutable original using the same OpenCV color and orientation convention as OCR. Encoding the full-size raster from scratch omits source metadata and trailing data. JPEG re-encoding can change pixel values. This derivative is transient and never replaces evidence, OCR input or report images. Unsupported, transparent or oversized derivatives fall back to local processing. No request redirects are followed. Local audit evidence references use the original SHA-256 and server identifiers. Officer inspection responses omit the raw `ai_analysis` envelope while retaining supported observations and evidence. See [evidence privacy and release checks](7-evidence-privacy.md).

Gemini must not:

- make a compliance decision;
- infer legal absence;
- turn an address into country of origin;
- invent declarations or citations;
- override PaddleOCR provenance, deterministic rules, or officer review;
- cause automatic switching to another provider/model.

## 7. Hybrid evidence reconciliation

Reconciliation compares PaddleOCR-derived candidates with Gemini observations while retaining provider evidence and conflicts. It can promote an explicit, grounded observation under controlled rules, but unsupported inferences remain in the advisory audit record and are not inserted into the authoritative candidate set.

The reconciler distinguishes:

- provider agreement;
- complementary observations;
- conflicting values requiring review;
- unsupported inference;
- unavailable advisory provider, with PaddleOCR path preserved.

This is evidence reconciliation, not AI voting. Deterministic rule services consume supported candidates and confirmed context, not raw Gemini authority.

## 8. Applicability, sufficiency, and rules

Applicability determines whether a rule belongs to the confirmed inspection context. Evidence sufficiency determines whether the captures and supporting observations can sustain that rule's evaluation. These are separate from capture-workflow completeness.

The deterministic services implement Legal Metrology checks and a scoped set of food-label checks, including supported ingredients, nutrition, veg/non-veg, licence, allergen, and related declarations. Visual presentation rules are conservative: a FRONT image is not automatically a principal display panel, and pixel measurements do not establish physical size without calibration.

### Officer food context and unit-price checks

For FOOD inspections, the context editor records single-ingredient status, food-category nutrition exemption, package-area nutrition exemption and vegetarian/non-vegetarian mark exemption. Each answer is yes, no or unknown. Unknown answers do not grant an exemption. Check the applicable provision and the outer package before confirming a small-package exemption. This control only scopes nutrition. It does not suppress licence format checks or establish package area from a photograph. See [FSSAI Labelling and Display Regulations, sections 5 and 8](https://stg-old.fssai.gov.in/upload/uploadfiles/files/Comp_Labelling%20Display_Version%20VIII_09_09_2025.pdf).

Apply Alembic revision `20261224_food_context` before deploying the backend. Existing rows without answers load as unknown. Partial updates preserve omitted answers, explicit null clears one answer and leaving FOOD clears the set. Changes invalidate the current review and preview. Confirmed answers travel with new report snapshots and the reproducibility record. Evaluation version v4 distinguishes the new assessment basis.

For applicable [LMPC Rule 6(11)](https://consumeraffairs.gov.in/public/upload/files/GSR226_1732871458.pdf) comparisons, the system checks the printed basis and compares the unit amount against MRP divided by the normalized quantity. Decimal rounding uses two places with ties rounded up for screening. A price discrepancy or non-single basis calls for officer review. Neither creates an automatic price-arithmetic violation. The existing rule for a clearly incompatible unit remains separate.

Per-rule results are:

- `PASS`
- `FAIL`
- `REVIEW_REQUIRED`
- `NOT_APPLICABLE`

Each result carries a deterministic reason and, where relevant, rule/legal references and evidence linkage.

## 9. Officer review and inspection lifecycle

Lifecycle states are `DRAFT`, `IN_PROGRESS`, `READY_FOR_REVIEW`, and `FINALIZED`.

The officer confirms package information before finalization. A declaration correction is an append-only overlay that preserves the first machine-observed value and all subsequent corrections. Applying a correction invalidates earlier review confirmation, reruns deterministic assessment, and invalidates only mutable draft report state. Finalized report snapshots remain immutable.

Finalization requires the implemented capture/analysis and current officer-review prerequisites. It locks inspection mutation and creates the durable report snapshot. It does not convert review/fail results into pass and does not automatically submit anything externally.

## 10. Persistence and storage

PostgreSQL stores authenticated users, inspection sessions, captures and audit state, corrections, report snapshots, dashboard/history data, and the approved legal-help corpus. Alembic manages schema evolution.

MinIO is the configured durable capture-object store. Object keys remain server-side. Client image access resolves legacy and current server-side keys through an authenticated inspection-authorized endpoint. Capture-state persistence is coordinated with object cleanup on failure.

Any in-process session cache is transient and is not a durable replacement for PostgreSQL or MinIO.

## 11. Reports

The report service builds a structured snapshot from the inspection state and provider/rule evidence. PDF is rendered with ReportLab and DOCX with python-docx; the evidence package supports officer-controlled downstream use.

Reports include inspection/capture context, workflow completeness, overall disposition, result counts, declaration information, deterministic findings, legal references, evidence images/crops where supported, provider conflicts/review, and officer/finalization metadata.

The disposition is derived from persisted findings and workflow state. `FINALIZED` means immutable and officer-approved for report generation; it is not synonymous with compliant.

## 12. Grounded legal-provision help

The legal-help service retrieves from an approved PostgreSQL corpus using local term weighting. It returns source-grounded explanatory material for supported Legal Metrology and food-label domains, or declines when sufficient authoritative material is not available. It does not generate a legal conclusion, alter a finding, or silently search unapproved sources.

## 13. Security boundaries

- Bearer JWT authentication is required for protected routes.
- Passwords are Argon2id hashes.
- Inspection ownership and Admin authorization are enforced server-side.
- CORS uses explicit approved origins with credentials; wildcard credentialed origins are prohibited.
- Storage credentials, API keys, server-side object keys, and base64 payloads are not client-facing.
- Secrets belong in local environment configuration and must not be committed.
- External handoff remains an explicit officer action.

## 14. Deployment

Docker Compose runs PostgreSQL, MinIO, the FastAPI backend, and the frontend. Database migrations must be current before relying on a deployment. Live Gemini, PostgreSQL, and MinIO validation depends on their respective configured services; infrastructure failures must be distinguished from code-test failures.

### Development and release boundaries

Compose is for local development with synthetic records. It uses the runtime image stage, local service credentials, source mounts and reload. PostgreSQL, the MinIO API and its console publish to loopback only. The web and API ports default to loopback. Limit any LAN override to a trusted demo network and reset it afterwards. Grant UID 10001 write access to the dedicated PaddleX cache on Linux. Keep the application directory read-only in releases.

Build from the backend context with `docker build -t drishti-api backend`. The default release stage runs as UID 10001 and sets production mode. Do not override the release flag. For a non-container deployment explicitly set `APP_ENV=production`. Run migrations using the release configuration before rollout. Do not mount the source tree or use reload. Drop capabilities, disable privilege escalation, restrict writable paths to temporary files and model caches, and set measured memory and CPU limits for the OCR workload.

### Release acceptance checklist

1. Keep the API behind an HTTPS ingress on a private network. Redirect HTTP at the edge before accepting credentials. Configure the browser with an HTTPS API URL. Set `CORS_ORIGINS` to exact HTTPS portal origins. Set `FORWARDED_ALLOW_IPS` to only the trusted ingress IPs or narrow CIDRs, and overwrite forwarded headers at ingress. The API rejects cleartext requests including probes. Use HTTPS health checks. Verify HTTP redirect, hostname, certificate chain and renewal, and test approved and unapproved preflights through the deployed edge. See [Uvicorn proxy settings](https://www.uvicorn.org/settings/).
2. Use private PostgreSQL routing and a dedicated account. Set `DATABASE_URL` with `sslmode=verify-full`, an explicit server hostname and trusted root certificate via `sslrootcert` or `PGSSLROOTCERT`. Verify the negotiated transport and rejection of a mismatched certificate. See [PostgreSQL certificate validation](https://www.postgresql.org/docs/current/libpq-ssl.html).
3. Pre-create the private MinIO bucket. Configure `MINIO_ENDPOINT`, `MINIO_BUCKET_NAME`, `MINIO_SECURE=true` and a dedicated non-root service identity. Grant only required bucket existence, location, list, policy inspection and capture read/write/delete operations. Startup accepts absent or deny-only bucket policies. Identity permissions, ACLs and network exposure still require operator verification. Confirm anonymous reads of a synthetic object are denied and retain redacted evidence. Keep storage and console off public ingress.
4. Store distinct generated secrets in the deployment secret manager. Use at least 32 random bytes for signing and strong independent database and object-store secrets. Supply Gemini credentials only for approved processing. Use the interactive administrator setup or inject bootstrap values only into a one-off provisioning job. Inventory each secret by service, owner, version and rotation date without recording values. Test replacement credentials, switch consumers, revoke the old versions and verify denial. Plan reauthentication when replacing the signing key. Record deployment evidence and rotation outcomes separately from source control.

### Authorization and state integrity

The API scopes inspection lookup by the authenticated officer before loading captures or report data. Inspectors can access their own cases. Administrators have organization-wide access including historical rows without an owner. Related references, history and dashboard use the same two-role boundary. There is no department or supervisor partition. Separate deployments are required where that scope is inappropriate.

Use the inspection response's opaque `revision` as the URL-encoded `expected_revision` query parameter for capture, context, clarification dismissal, correction, review and finalization requests. Production rejects omissions with HTTP 428. Development accepts older clients during migration. All writes through the inspection state service recheck the loaded revision and owner under a row lock. A conflict returns HTTP 409. Reload, reconcile changes and reconfirm as needed. Never replay an officer decision automatically. A pending photograph should remain queued until the server confirms it.

Finalization commits the reviewed state and matching report together. A stored report must match its inspection ID and report ID. Missing or invalid frozen reports require administrator review. Downloading PDF and DOCX uses a transient copy. A regulatory ZIP requires a frozen deterministic failure, a complete one-to-one capture inventory, durable originals with matching hashes, and successful PDF and DOCX generation. A missing original or failed rendering blocks release with HTTP 503. An integrity conflict returns HTTP 409. The manifest records original counts and the paths and SHA-256 digests of the originals and both reports. Preserve the frozen state and investigate missing evidence through the approved restore procedure. A hash list is not a digital signature. Manual portal handoff remains separate.

Before a shared deployment, verify the runtime database identity separately from the migration owner. Deny runtime schema ownership, DDL, direct client access, and update/delete privileges on capture and report rows. Permit only required table operations, including insertion of new evidence and snapshots, and verify grants with the deployed identities. Check row-level policies and object retention independently. Application-level locking and role tests cannot establish production database grants, storage immutability or jurisdictional authorization.

The optional [PostgreSQL runtime group template](9-runtime-grants.sql) targets a fresh migrated database and the public schema. Have the database owner review the script before using psql. It creates a non-login group only. Assign it to a separate restricted service login, verify effective grants including inherited privileges, and keep migration, recovery and maintenance credentials outside the API. The development Compose stack uses a single identity and does not apply this template. PostgreSQL row-level security is not enabled by these migrations. Allow database connections only over private verified transport from approved backend and operator services. Do not expose tables directly to browsers or managed data clients.

All enrollment and bootstrap writers must use the same transaction advisory lock. Drain old workers before upgrading. The lock coordinates participating writers only. The database identity still needs INSERT for account creation, captures and report snapshots. Restrict its use to the API and audit privileged database access independently. The group has no grant to update or delete original photographs or snapshots, change inspection ownership or reset passwords.
