import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = async (path) =>
  readFile(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('primary navigation exposes only the five officer portal destinations', async () => {
  const app = await source('App.jsx');

  for (const label of [
    'Dashboard',
    'Inspect Product',
    'Inspection History',
    'Reports',
    'Rule Library',
  ]) {
    assert.match(app, new RegExp(`label: '${label}'`));
  }

  assert.doesNotMatch(
    app,
    /Advanced Tools|Technical Analysis|SingleImageAnalyzer/,
  );
});

test('internal identifiers are not formatted for display or downloaded filenames', async () => {
  const files = await Promise.all([
    source('App.jsx'),
    source('pages/Dashboard.jsx'),
    source('pages/InspectionHistory.jsx'),
    source('pages/MultiViewInspection.jsx'),
    source('pages/PrepareCase.jsx'),
    source('services/api.js'),
  ]);

  const presentation = files.join('\n');

  assert.doesNotMatch(
    presentation,
    /substring\(0,\s*8\)|Inspection ID:|Case Ref:|Case #|Evidence IDs:/,
  );

  assert.match(
    presentation,
    /DRISHTI_Inspection_Report\.pdf/,
  );

  assert.match(
    presentation,
    /DRISHTI_Evidence_Package\.zip/,
  );
});

test('dashboard metrics remain bound to authoritative dashboard response fields', async () => {
  const dashboard = await source('pages/Dashboard.jsx');

  // Dashboard data must come from the API response.
  assert.match(dashboard, /getDashboardSummary/);
  assert.match(dashboard, /workflow_counts: workflow/);
  assert.match(dashboard, /compliance_counts: compliance/);
  assert.match(dashboard, /attention_counts: attention/);
  assert.match(dashboard, /recent_inspections: recent/);

  // New mutually exclusive primary dashboard cards.
  assert.match(dashboard, /label="Total inspections"/);
  assert.match(dashboard, /label="Compliant \/ Clear"/);
  assert.match(dashboard, /label="Non-Compliant"/);
  assert.match(dashboard, /label="Needs Review"/);

  // Card values must remain dynamically bound to backend counts.
  assert.match(
    dashboard,
    /value=\{compliance\.compliant_clear\}/,
  );

  assert.match(
    dashboard,
    /value=\{compliance\.non_compliant\}/,
  );

  assert.match(
    dashboard,
    /value=\{compliance\.needs_review\}/,
  );

  // User-facing explanations.
  assert.match(
    dashboard,
    /No confirmed violations or pending action/,
  );

  assert.match(
    dashboard,
    /Confirmed statutory violations/,
  );

  assert.match(
    dashboard,
    /Officer review or additional evidence required/,
  );

  // Existing lower attention section remains a detail breakdown.
  assert.match(
    dashboard,
    /Confirmed non-compliance/,
  );

  assert.match(
    dashboard,
    /Additional package evidence required/,
  );

  // Old primary-card wording must not return.
  assert.doesNotMatch(
    dashboard,
    /Possible violations|label="Finalized inspections"/,
  );
});

test('presentation checks do not expose photograph highlighting controls', async () => {
  const panel = await source(
    'components/ocr/EvidenceInspectorPanel.jsx',
  );

  const presentationSection = panel.slice(
    panel.indexOf('export const PackagePresentationChecks'),
    panel.indexOf('export const EvidenceInspectorPanel'),
  );

  assert.doesNotMatch(
    presentationSection,
    /View supporting photograph|onSelectEvidence/,
  );

  assert.match(
    panel.slice(
      panel.indexOf('export const EvidenceInspectorPanel'),
    ),
    /View supporting photograph/,
  );
});

test('legal help is officer-facing and finalized context is rendered read-only', async () => {
  const [panel, inspection, api] = await Promise.all([
    source('components/ocr/EvidenceInspectorPanel.jsx'),
    source('pages/MultiViewInspection.jsx'),
    source('services/api.js'),
  ]);

  assert.match(panel, /legal-help-button/);
  assert.match(panel, /Retrieving legal guidance/);
  assert.match(panel, /getGroundedExplanation/);

  assert.doesNotMatch(
    panel,
    /getGroundedExplanation\(queryText, domainText, '2026-08-27'\)/,
  );

  assert.match(panel, /getVisualPresentationReason/);

  assert.match(
    api,
    /api\.post\('\/rag\/explain'/,
  );

  assert.match(
    inspection,
    /isFinalized \? \(\s*<div className="mt-3 space-y-3">/,
  );

  assert.match(
    inspection,
    /Officer-provided product origin classification/,
  );
});

test('missing optional captures remain neutral and finalized context shows provenance', async () => {
  const inspection = await source(
    'pages/MultiViewInspection.jsx',
  );

  assert.match(
    await source('components/inspection/CaptureChecklist.jsx'),
    /latestCapture \? <><Lock size=\{12\} \/> Captured · Locked<\/> : 'Not captured'/,
  );

  assert.match(
    inspection,
    /Inspection context \{isFinalized && '\(Read-only\)'\}/,
  );

  assert.match(
    inspection,
    /Finalized package record is immutable/,
  );
});

test('portal motion is restrained and respects reduced-motion preferences', async () => {
  const [styles, app, panel] = await Promise.all([
    source('index.css'),
    source('App.jsx'),
    source('components/ocr/EvidenceInspectorPanel.jsx'),
  ]);

  assert.match(
    styles,
    /portal-section-in 220ms ease-out/,
  );

  assert.match(
    styles,
    /portal-content-in 200ms ease-out/,
  );

  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)/,
  );

  assert.match(
    app,
    /className="portal-view"/,
  );

  assert.match(
    panel,
    /portal-result-reveal/,
  );

  assert.doesNotMatch(
    styles + app,
    /count-up|spotlight|glare|dot-grid|animated-gradient/i,
  );
});

test('inspection workspace uses balanced columns and a final full-width presentation disclosure', async () => {
  const [inspection, panel, styles] = await Promise.all([
    source('pages/MultiViewInspection.jsx'),
    source('components/ocr/EvidenceInspectorPanel.jsx'),
    source('index.css'),
  ]);

  assert.match(
    styles,
    /grid-template-columns: minmax\(0, 1\.4fr\) minmax\(380px, 1fr\)/,
  );

  assert.match(
    styles,
    /\.workspace-photographs \{ order: 1; \}/,
  );

  assert.match(
    styles,
    /\.workspace-package-information \{ order: 2; \}/,
  );

  assert.match(
    styles,
    /\.workspace-assessment \{ order: 3; \}/,
  );

  assert.match(
    styles,
    /\.workspace-details \{ order: 4; \}/,
  );

  assert.ok(
    inspection.indexOf('<PackagePresentationChecks') >
      inspection.indexOf('workspace-details'),
  );

  assert.match(
    panel,
    /const \[isOpen, setIsOpen\] = useState\(false\)/,
  );

  assert.match(
    panel,
    /aria-expanded=\{isOpen\}/,
  );

  assert.match(
    panel,
    /md:grid-cols-2 xl:grid-cols-3/,
  );
});

test('approved DRISHTI branding appears on login, header and browser icons', async () => {
  const [auth, app, html] = await Promise.all([
    source('components/auth/AuthPortal.jsx'),
    source('App.jsx'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
  ]);

  assert.match(
    auth,
    /drishti-logo-full\.png/,
  );

  assert.match(
    auth,
    /DRISHTI — Packaged Commodity Inspection Portal — Every Label Counts/,
  );

  assert.match(
    app,
    /drishti-logo-header\.png/,
  );

  assert.match(
    app,
    /drishti-icon\.png/,
  );

  assert.match(
    app,
    /alt="DRISHTI"/,
  );

  for (const size of [16, 32, 48, 64]) {
    assert.match(
      html,
      new RegExp(`favicon-${size}\\.png`),
    );
  }

  assert.match(
    html,
    /DRISHTI — Packaged Commodity Inspection Portal/,
  );
});

test('responsive registers keep headers and both download actions attached to their record', async () => {
  for (const page of ['Dashboard', 'InspectionHistory']) {
    const ui = await source(`pages/${page}.jsx`);
    assert.match(ui, /<table role="table"[^>]*record-table/);
    assert.equal(ui.match(/<th role="columnheader"/g)?.length, 6);
    assert.equal(ui.match(/<td role="cell" data-label=/g)?.length, 6);
    assert.match(ui, /item.has_report &&/);
    assert.match(ui, /<ReportDownloads inspectionId=\{item.inspection_id\}/);
  }
  const buttons = await source('components/ReportDownloads.jsx');
  assert.match(buttons, /download\('PDF', downloadReportPdf\)/);
  assert.match(buttons, /download\('Word', downloadReportDocx\)/);
  assert.equal(buttons.match(/disabled=\{!!busy\}/g)?.length, 2);
  assert.match(buttons, /await request\(inspectionId\)/);
  assert.match(buttons, /role="alert"/);
});

test('reports retain the finalized filter on reset and the rule library offers retry', async () => {
  const register = await source('pages/InspectionHistory.jsx');
  assert.match(register, /setLifecycleStatus\(reportsOnly \? 'FINALIZED' : ''\)/);
  const library = await source('pages/RuleLibrary.jsx');
  assert.match(library, /catch \(err\)/);
  assert.match(library, /onClick=\{fetchRules\}>Retry/);
});


test('declaration toggles show the observation and keep every status in expanded details', async () => {
  const panel = await source('components/ocr/EvidenceInspectorPanel.jsx');
  const toggle = panel.split('className="finding-toggle">')[1].split('</button>')[0];
  assert.match(toggle, /req.name/);
  assert.match(toggle, /match.recordedValue/);
  assert.match(toggle, /ChevronDown/);
  assert.doesNotMatch(toggle, /status|badge/i);
  assert.match(panel, /finding-body[^>]*>\s*\{badge\}/);
  const record = await source('pages/MultiViewInspection.jsx');
  assert.doesNotMatch(record, /record-counts|statutory requirements checked/);
  assert.match(record, /<ReportDownloads [^>]*inspectionId=\{session.inspection_id\}/);
});
