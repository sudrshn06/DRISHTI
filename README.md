<div align="center">

<!-- TODO: add docs/assets/banner.png (remove this comment once added) -->
<!-- <img src="docs/assets/banner.png" alt="DRISHTI banner" width="100%"> -->

# 👁️ DRISHTI

### Packaged Commodity Inspection Portal — *Every Label Counts*


*Legal Metrology packaged-commodity compliance, evidence first.*

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![MinIO](https://img.shields.io/badge/MinIO-C72E49?style=for-the-badge&logo=minio&logoColor=white)
![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-Advisory_Only-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)

**[🗺️ Quest Map](#️-quest-map)** ·
**[🚀 Quick Start](#-quick-start-3-steps)** ·
**[🔬 Inspection Pipeline](#-the-inspection-pipeline)** ·
**[🛡️ Safety Model](#️-decision--safety-model)** ·
**[📚 Docs](#-documentation)**

</div>

---

## 🗺️ Quest Map

| Level | Section | What you'll learn |
|:---:|---|---|
| 🎯 1 | [Why DRISHTI?](#-why-drishti) | The problem and the idea |
| 🔬 2 | [Inspection Pipeline](#-the-inspection-pipeline) | The 9-stage workflow |
| 🏆 3 | [Capabilities Unlocked](#-capabilities-unlocked) | What is implemented today |
| ⚖️ 4 | [Rule Outcomes](#️-rule-outcomes-the-scoreboard) | `PASS` / `FAIL` / `REVIEW_REQUIRED` / `NOT_APPLICABLE` |
| 🛡️ 5 | [Decision & Safety Model](#️-decision--safety-model) | Why officers stay in control |
| 🧰 6 | [Tech Inventory](#-tech-inventory) | The stack |
| 🚀 7 | [Quick Start](#-quick-start-3-steps) | Run it with Docker |
| 🧑‍💻 8 | [Local Development](#-local-development) | Frontend & backend dev |
| 📁 9 | [Repository Guide](#-repository-guide) | Where things live |
| 📚 10 | [Documentation](#-documentation) | Deep-dive docs |
| ⚠️ 11 | [Legal Notice](#️-legal-notice) | Read before external use |

---

## 🎯 Why DRISHTI?

Manual packaged-commodity inspection forces officers to read dense declarations across several package surfaces while applying product-specific regulatory requirements. It is slow, repetitive and easy to get wrong.

**DRISHTI** turns captured package evidence into a **structured, traceable inspection workflow**, while keeping every legal decision **deterministic and officer-controlled**.

It is an evidence-first packaged-commodity inspection and decision-support system for **Legal Metrology inspectors**. An authenticated officer can:

> 📸 capture package surfaces → 🔍 assess image quality → 📝 extract visible declarations → 🤝 reconcile machine observations → ⚖️ apply deterministic regulatory rules → 🧾 review evidence → ✅ finalize an evidence-backed report

> [!IMPORTANT]
> **DRISHTI does not replace the inspecting officer.**
> Gemini observations are *contextual and advisory* and never make a legal decision. PaddleOCR is the **sole OCR engine**. Deterministic Legal Metrology and scoped FSSAI label rules are **authoritative**. Officer approval is **mandatory** for finalization and for any external portal handoff.

<!-- TODO: add a hero screenshot or GIF of the inspection flow -->
<!-- ![DRISHTI demo](docs/assets/demo.gif) -->

---

## 🔬 The Inspection Pipeline

```mermaid
flowchart LR
    A[📸 Capture] --> B[🖼️ Image Quality<br/>Validation]
    B --> C[🔤 PaddleOCR]
    C --> D[👁️ Contextual<br/>Vision]
    D --> E[🤝 Evidence<br/>Reconciliation]
    E --> F[📋 Applicability &<br/>Evidence Sufficiency]
    F --> G[⚖️ Deterministic<br/>Regulatory Rules]
    G --> H[🧑‍⚖️ Officer Review]
    H --> I[🧾 Finalized<br/>Evidence-backed Report]
```

<details>
<summary><b>🕹️ Stage-by-stage breakdown (click to expand)</b></summary>

| Stage | Name | Role |
|:---:|---|---|
| 1 | **Capture** | Guided desktop and mobile capture, including rear-camera input on supported phones |
| 2 | **Image Quality Validation** | Image decoding, file validation, SHA-256 integrity metadata, OpenCV quality checks |
| 3 | **PaddleOCR** | Text detection and recognition with confidence and source coordinates |
| 4 | **Contextual Vision** | Optional Gemini vision using a configured model and a constrained schema (advisory only) |
| 5 | **Evidence Reconciliation** | Hybrid reconciliation with provider provenance, conflict review, and unsupported-inference blocking |
| 6 | **Applicability & Sufficiency** | Decides which rules apply and whether the evidence is enough to evaluate them |
| 7 | **Deterministic Rules** | Legal Metrology and scoped FSSAI label assessment |
| 8 | **Officer Review** | Officer-confirmed package information and append-only declaration corrections |
| 9 | **Finalized Report** | Immutable report snapshot with PDF, DOCX and evidence-package output |

</details>

<details>
<summary><b>📸 Capture plan: what "complete" really means</b></summary>

The default capture plan requires **FRONT** and **BACK** photographs and permits additional package surfaces.

- `FRONT` identifies the **camera perspective**. It is *not* automatically the statutory principal display panel.
- Completing the capture plan completes the *requested workflow*. It does **not** prove that every possible declaration-bearing surface was inspected.
- The active plan therefore keeps `absence_evaluation_eligible=False`.

See [`docs/6-absence-evaluation-safety.md`](docs/6-absence-evaluation-safety.md) for the full absence-evaluation boundary.

</details>

---

## 🏆 Capabilities Unlocked

All items below are implemented, as documented by the project.

| | Achievement | Details |
|:---:|---|---|
| ✅ | **Guided Capture** | Desktop and mobile, with rear-camera input on supported phones |
| ✅ | **Image Guardian** | Decoding, file validation, SHA-256 integrity metadata, OpenCV quality checks |
| ✅ | **OCR Engine** | PaddleOCR detection and recognition with confidence and source coordinates |
| ✅ | **Contextual Vision** | Optional Gemini, configured model, constrained schema |
| ✅ | **Evidence Reconciler** | Provider provenance, conflict review, unsupported-inference blocking |
| ✅ | **Officer-in-the-Loop** | Confirmed package info and append-only declaration corrections |
| ✅ | **Rule Engine** | Deterministic Legal Metrology and scoped FSSAI label assessment |
| ✅ | **Explicit Outcomes** | `PASS`, `FAIL`, `REVIEW_REQUIRED`, `NOT_APPLICABLE` |
| ✅ | **Persistent Data** | PostgreSQL for inspections, users, report snapshots and the approved legal-help corpus |
| ✅ | **Secure Evidence Storage** | MinIO with authenticated, inspection-authorized image retrieval |
| ✅ | **Portal UI** | Dashboard, history, rule library, evidence views, responsive government-portal design |
| ✅ | **Immutable Reports** | Finalized snapshots with PDF, DOCX and evidence-package output |
| ✅ | **Legal Help** | Grounded provision help over an approved local corpus |
| ✅ | **Access Control** | JWT auth, Argon2id password hashing, Inspector/Admin roles, ownership controls |

---

## ⚖️ Rule Outcomes: The Scoreboard

| Outcome | Meaning |
|:---:|---|
| 🟢 `PASS` | Applicability, required evidence and deterministic conditions are all satisfied |
| 🔴 `FAIL` | Backed by rule-specific evidence **and** a legal reference |
| 🟡 `REVIEW_REQUIRED` | Evidence is missing or contradictory. No value is invented and no absence is assumed |
| ⚪ `NOT_APPLICABLE` | The rule does not apply to the confirmed context. It is **not** a pass |

---

## 🛡️ Decision & Safety Model

> **Rule of the game: the officer always has the final move.**

- ✅ A rule can pass **only** when its applicability, required evidence and deterministic conditions are satisfied.
- 🔎 Missing or contradictory evidence produces **review**, never an invented value or an unsupported legal absence.
- 📜 A `FAIL` must be supported by **rule-specific evidence and a legal reference**.
- ⚪ `NOT_APPLICABLE` means the rule does not apply to the confirmed context. It is not a pass.
- 🔒 A finalized inspection is **locked and auditable**. Finalization is a workflow state, *not* a declaration that the product is compliant.
- 🚨 Provider failures are **explicit**. DRISHTI does not silently switch OCR engines, Gemini providers or models, and it does not fabricate output.

<details>
<summary><b>🤖 Who is allowed to decide what?</b></summary>

| Component | Role | Authority |
|---|---|---|
| **PaddleOCR** | Sole OCR engine | Text extraction |
| **Gemini** | Contextual vision | 🟠 *Advisory only*, never a legal decision |
| **Deterministic rules** | Legal Metrology + scoped FSSAI label rules | 🟢 *Authoritative* |
| **Inspecting officer** | Reviews evidence, confirms context | 🟢 *Mandatory* for finalization and any external portal handoff |

</details>

---

## 🧰 Tech Inventory

| Layer | Implemented technology |
|---|---|
| 🖥️ **Frontend** | React 19, Vite, Tailwind CSS, Axios, Recharts, Lucide icons |
| ⚙️ **API** | FastAPI, Pydantic, SQLAlchemy, Alembic |
| 🔤 **OCR & image processing** | PaddleOCR, PaddlePaddle, OpenCV |
| 👁️ **Contextual vision** | Google Gemini (configured as a non-authoritative provider) |
| ⚖️ **Decision support** | Deterministic Python Legal Metrology and scoped FSSAI label rules |
| 🗄️ **Data** | PostgreSQL |
| 📦 **Object storage** | MinIO |
| 🧾 **Reports** | ReportLab (PDF), python-docx (DOCX), evidence-package generation |
| 🔐 **Authentication** | JWT and Argon2id |
| 🐳 **Local deployment** | Docker Compose |

---

## 🚀 Quick Start (4 Steps)

**Prerequisites**

- 🐳 Docker Desktop with Docker Compose
- 🔌 Free ports: `3000`, `8000`, `5432`, `9000`, `9001`
- 🔑 Project environment configured locally. **Never commit secrets.**

**Step 1 · Clone**

```bash
git clone https://github.com/sudrshn06/DRISHTI.git
cd DRISHTI
```

**Step 2 · Configure your environment locally**

For a new installation, copy `.env.example` to `.env`. Supply a unique `MINIO_ROOT_USER` and separate random values for `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD` and `JWT_SECRET_KEY`. Use 32 random bytes encoded as hex for each so the database URL remains valid. For existing volumes retain the matching credentials until a coordinated rotation. Never overwrite an existing private configuration.

Development services bind to loopback by default. For a restricted LAN demo set `DEV_BIND_ADDRESS` to the laptop’s specific LAN IPv4 address and include the exact frontend origin in the JSON array `CORS_ORIGINS`. Use that LAN address on both devices. Database and storage ports stay on loopback. See [deployment safeguards](docs/2-architecture.md#14-deployment) before deploying.

**Step 3 · Launch**

```bash
docker compose up -d --build
```

Before upgrading an existing installation, follow the [session migration and recovery checklist](docs/8-session-lifecycle.md). Earlier tokens require a fresh sign-in.

**Step 4 · Enroll officers**

Existing administrators can sign in directly. On a fresh installation, after database migrations, a trusted operator creates the first administrator once.

```bash
docker compose exec backend python -m app.bootstrap_admin
```

Follow the prompts and use a unique password. For an installation with existing inspectors and no administrator, verify the roster and append `--existing-inspectors`. This creates a separate account. An existing administrator, even if inactive, blocks bootstrap. Use your authorized account recovery process in that case.

For unattended provisioning only, `--from-env` reads `ADMIN_BOOTSTRAP_USERNAME`, `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`. Supply fresh credentials through protected configuration, remove them after setup and recreate the backend without those settings. Never reuse old example credentials.

After verifying an officer’s identity and authorization, use **Dashboard → Create inspector account** and transfer credentials privately. Review previously registered accounts separately. Existing accounts retain their current access.

**🎮 Your game board**

| Service | Address |
|---|---|
| 🖥️ Frontend | http://localhost:3000 |
| ⚙️ Backend API | http://localhost:8000 |
| 📖 API documentation | http://localhost:8000/api/docs |
| ❤️ Health check | http://localhost:8000/api/health |
| 🗄️ PostgreSQL | `localhost:5432` |
| 📦 MinIO API | `localhost:9000` |
| 🎛️ MinIO console | `localhost:9001` |

> The frontend derives its default API hostname from the page being viewed. This supports approved LAN development origins without hardcoding a single workstation address.

---

## 🧑‍💻 Local Development

Backend dependencies and database/environment settings are defined under `backend/`. Frontend commands run from `frontend/`:

```bash
npm install
npm run dev     # start the dev server
npm test        # run frontend tests
npm run lint    # lint
npm run build   # production build
```

Backend tests use `pytest`. Database, object-storage or live-provider tests require their corresponding services and credentials. **Service failures must be reported separately from code regressions.**

---

## 📁 Repository Guide

```text
DRISHTI/
├── backend/
│   ├── alembic/                 # Database migrations
│   ├── app/
│   │   ├── api/routes/          # Auth, inspection, OCR, dashboard, RAG
│   │   ├── core/                # Configuration, security, middleware
│   │   ├── models/              # SQLAlchemy persistence models
│   │   ├── schemas/             # API and provider validation models
│   │   └── services/            # OCR, vision, reconciliation, rules, reports
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/          # Inspection, evidence, auth, shared UI
│   │   ├── pages/               # Dashboard, inspection, history, rules
│   │   └── services/            # API, device queue, session state
│   └── tests/
├── docs/                        # Product, architecture, rules, history, design, safety
└── docker-compose.yml
```

---

## 📚 Documentation

| 📘 Doc | Topic |
|---|---|
| [Product definition](docs/1-product.md) | What DRISHTI is and why |
| [System architecture](docs/2-architecture.md) | How the pieces fit together |
| [Engineering rules](docs/3-rules.md) | Rules the codebase follows |
| [Historical development plan](docs/4-phases.md) | How the project evolved |
| [Current design system](docs/5-design.md) | UI and visual language |
| [Absence-evaluation safety boundary](docs/6-absence-evaluation-safety.md) | When "not found" is allowed to mean "absent" |

---

## ⚠️ Legal Notice

DRISHTI provides **evidence-backed decision support**. Its output is not, by itself, a statutory finding, legal opinion, complaint or enforcement action. An authorized officer must review the captured evidence, confirmed context, applicable provisions and deterministic findings before finalization or external use.

---

<div align="center">



</div>
