# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Primary:** Legal Metrology inspectors / authorized officers conducting packaged-commodity inspections on desktop and mobile devices.
- **Secondary:** Admin users managing system oversight and inspection records.

## Product Purpose
DRISHTI (*Packaged Commodity Inspection Portal — Every Label Counts*, SIH PS ID `SIH26034`) turns captured package evidence into a structured, traceable inspection workflow while keeping legal decisions deterministic and officer-controlled. Success means an authenticated officer can reliably capture package surfaces, verify image quality, reconcile extracted declarations, review deterministic regulatory findings, and finalize an auditable, evidence-backed report.

## Positioning
An evidence-first decision-support system that **never replaces the inspecting officer**:
- **PaddleOCR** is the sole OCR engine.
- **Google Gemini** provides contextual, advisory vision only and never makes a legal decision.
- **Deterministic Python rules** (Legal Metrology and scoped FSSAI label rules) are authoritative, producing explicit `PASS`, `FAIL`, `REVIEW_REQUIRED`, and `NOT_APPLICABLE` outcomes.
- **Officer approval** is mandatory for finalization and any external portal handoff.

## Operating Context
- **Environments:** Both office/desktop review and mobile-first rear-camera field capture in low or variable lighting, with strict offline/low-bandwidth resilience.
- **Core workflow:** Capture (`FRONT` & `BACK` required by default, additional surfaces permitted) → Image Quality Validation → PaddleOCR → Contextual Vision → Evidence Reconciliation → Applicability & Evidence Sufficiency → Deterministic Regulatory Rules → Officer Review → Finalized Evidence-backed Report (PDF, DOCX, and evidence package).
- **Documents & materials:** Inspection dashboard, history, rule library, evidence views, grounded legal-provision help over an approved local corpus, and immutable finalized report snapshots.

## Capabilities and Constraints
- **Safety & legal boundaries:**
  - `FRONT` identifies camera perspective, not the statutory principal display panel.
  - Default capture plan keeps `absence_evaluation_eligible=False`.
  - Missing or contradictory evidence produces `REVIEW_REQUIRED`, never an invented value or unsupported legal absence.
  - `FAIL` must be supported by rule-specific evidence and a legal reference; `NOT_APPLICABLE` is not a pass.
  - Finalization locks the inspection as an auditable workflow state, not a declaration of product compliance.
  - Provider failures must be explicit—no silent switching of OCR engines, Gemini providers, or models, and no fabricated output.
- **Security & persistence:** JWT authentication, Argon2id password hashing, Inspector/Admin roles, inspection ownership controls, PostgreSQL persistence, and MinIO object storage with authenticated image retrieval.

## Brand Commitments
- **Name & tagline:** DRISHTI — *Packaged Commodity Inspection Portal — Every Label Counts*
- **Tone:** Authoritative, clear, evidence-backed government-portal UI.

## Evidence on Hand
- Repository documentation: `README.md` and `docs/` (`1-product.md` through `6-absence-evaluation-safety.md`).
- No external testimonials or press claims; do not fabricate compliance or enforcement claims.

## Product Principles
1. **Officer-in-the-loop authority:** Machine observations are advisory; deterministic rules and officer sign-off govern all legal outcomes.
2. **Evidence traceability:** Every finding must trace back to captured, integrity-checked (SHA-256) package evidence and specific legal provisions.
3. **Explicit uncertainty over false certainty:** Surface conflicts, missing evidence, and provider failures explicitly rather than guessing or silently falling back.
4. **Field-ready resilience:** Support mobile rear-camera capture in variable lighting and low-bandwidth/offline-resilient workflows.

## Accessibility & Inclusion
- Standard government-portal accessibility: WCAG AA compliance, full keyboard navigation, and high-contrast readability for dense regulatory declarations and evidence review.
