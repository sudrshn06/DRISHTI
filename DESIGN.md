---
name: DRISHTI
description: Packaged Commodity Inspection Portal — Every Label Counts
colors:
  authority-navy: "#102a43"
  authority-navy-soft: "#163a5f"
  statutory-teal: "#087f83"
  statutory-teal-soft: "#e8f6f5"
  compliance-green: "#278342"
  compliance-green-soft: "#edf8f0"
  review-amber: "#b7791f"
  review-amber-soft: "#fff8e8"
  violation-red: "#b42318"
  violation-red-soft: "#fff1ef"
  ink-primary: "#1f2937"
  ink-muted: "#64748b"
  border-subtle: "#d9e2e8"
  border-strong: "#c8d5dd"
  surface-page: "#f4f7f8"
  surface-soft: "#f7fafb"
  surface-cream: "#f6f4ef"
  surface-white: "#ffffff"
typography:
  body:
    fontFamily: "\"Noto Sans\", \"Segoe UI\", Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  heading:
    fontFamily: "\"Noto Sans\", \"Segoe UI\", Arial, sans-serif"
    fontWeight: 600
    letterSpacing: "-0.01em"
rounded:
  control: "10px"
  card: "18px"
spacing:
  page-gutter: "20px"
  workspace-gap: "24px"
components:
  portal-card:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.card}"
  button-primary:
    backgroundColor: "{colors.authority-navy}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.control}"
  input-field:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.control}"
---

# Design System: DRISHTI

## Overview
**Creative North Star: "The Statutory Ledger"**
DRISHTI is a crisp, authoritative, evidence-first government portal designed for Legal Metrology inspectors. Every surface prioritizes scanability, deterministic clarity, and officer-controlled decision-making over decorative ornament.

The visual language pairs deep statutory navy with calm, clinical teal accents and cool slate-tinted neutrals. Softly lifted cards with crisp 1px borders organize dense regulatory declarations, OCR evidence, and rule outcomes into a calm, high-contrast workspace that works equally well on an office desktop and a mobile rear-camera field device.

**Key Characteristics:**
- **Authoritative & calm:** Deep navy headings (`#102a43`) and cool slate-gray grounds (`#f4f7f8`) keep long inspection sessions legible.
- **Explicit semantic status:** `PASS`, `FAIL`, `REVIEW_REQUIRED`, and `NOT_APPLICABLE` outcomes use distinct, high-contrast semantic pairs.
- **Softly lifted structure:** Ambient navy-tinted shadows (`rgba(16, 42, 67, 0.06–0.12)`) paired with 1px `#d9e2e8` borders.

## Colors
A restrained civic palette anchored by statutory navy, clinical teal, and high-contrast semantic status pairs.

### Primary
- **Authority Navy** (`#102a43`): Headings (`h1`, `h2`), primary navigation, and primary action anchors.
- **Authority Navy Soft** (`#163a5f`): Secondary navy surfaces, hover states, and indigo-600 theme mapping.

### Secondary
- **Statutory Teal** (`#087f83`): Focus rings, active interactive states, and subtle top-left radial page ambiance (`rgba(8, 127, 131, 0.06)`).
- **Statutory Teal Soft** (`#e8f6f5`): Active pills, info callouts, and subtle highlights.

### Semantic Status
- **Compliance Green** (`#278342` on `#edf8f0`): `PASS` rule outcomes and verified states.
- **Review Amber** (`#b7791f` on `#fff8e8`): `REVIEW_REQUIRED` outcomes and officer-attention prompts.
- **Violation Red** (`#b42318` on `#fff1ef`): `FAIL` outcomes, destructive actions, and explicit provider errors.

### Neutral
- **Ink Primary** (`#1f2937`): Body copy and primary data values.
- **Ink Muted** (`#64748b`): Metadata, timestamps, and secondary labels.
- **Border Subtle / Strong** (`#d9e2e8` / `#c8d5dd`): Card hairlines and form control borders.
- **Surface Page / Soft / White** (`#f4f7f8` / `#f7fafb` / `#ffffff`): Layered page and card grounds.

## Typography
**Display / Body Fonts:** `"Noto Sans", "Segoe UI", Arial, sans-serif` — chosen for reliable multi-script legibility, crisp tabular figures, and government-portal clarity.

### Hierarchy
- **Headings (`h1`–`h4`)** (600, `-0.01em` tracking, `#102a43` on `h1`/`h2`): Section and page titles.
- **Body** (400, `1rem`, `1.5` line-height, `text-wrap: pretty` on `p`): Evidence descriptions, rule explanations, and form labels.

## Layout
- **Page Container (`.portal-page`):** `width: min(1520px, calc(100% - 40px))`, centered, `padding-block: 30px 52px`, `min-width: 320px`.
- **Inspection Workspace (`.inspection-workspace-grid`):** Two-column grid (`minmax(0, 1.4fr) minmax(380px, 1fr)`) with `24px` gap, aligning evidence capture/review alongside deterministic rule findings.

## Elevation & Depth
Softly lifted cards using ambient navy-tinted shadows (`rgba(16, 42, 67, ...)`) combined with crisp `1px solid #d9e2e8` borders.

**Shadow Vocabulary:**
- `--portal-shadow-soft`: `0 8px 24px rgba(16, 42, 67, 0.06)` — Default `.portal-card` resting elevation.
- `--drishti-shadow`: `0 12px 30px rgba(16, 42, 67, 0.07)` — Elevated panels.
- `--portal-shadow`: `0 16px 40px rgba(16, 42, 67, 0.08)` — Popovers and prominent containers.
- `--drishti-shadow-strong`: `0 20px 48px rgba(16, 42, 67, 0.12)` — Modals and high-priority overlays.

## Shapes
- **Cards (`.portal-card`):** `18px` border-radius, `1px solid #d9e2e8` border, `rgba(255, 255, 255, 0.97)` background, `overflow: clip`.
- **Controls (`button`, `input`, `select`, `textarea`):** `10px` border-radius.

## Components
- **Portal Card (`.portal-card`):** Softly lifted evidence or rule container; `18px` radius, `1px solid #d9e2e8`, `--portal-shadow-soft`.
- **Buttons:** `10px` radius, `160ms ease` color/background/border/shadow transitions, `120ms ease` active `translateY(1px)` press feedback, and `3px solid rgba(8, 127, 131, 0.22)` `:focus-visible` ring.
- **Inputs / Selects / Textareas:** `10px` radius, `#c8d5dd` border, `#ffffff` background, `#aebfca` hover border, `#087f83` focus border with `0 0 0 3px rgba(8, 127, 131, 0.10)` ring.

## Do's and Don'ts
### Do:
- **Do** use `#102a43` for primary headings and `#087f83` for focus rings and interactive highlights.
- **Do** pair semantic status text (`#278342`, `#b7791f`, `#b42318`) with their corresponding soft backgrounds (`#edf8f0`, `#fff8e8`, `#fff1ef`) to preserve WCAG AA contrast.
- **Do** maintain `min-width: 320px` and `24px` workspace gaps so mobile field capture and desktop review remain uncluttered.

### Don't:
- **Don't** use pure black (`#000000`) shadows; always use navy-tinted `rgba(16, 42, 67, ...)` shadows.
- **Don't** introduce decorative gradients or saturated backgrounds that compete with package evidence photographs.
