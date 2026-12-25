import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  buildRegulatoryEscalationSummary,
  getConfirmedFailFindings,
  getFindingPresentation,
  getProductIdentity,
  isRegulatoryEscalationAvailable,
} from '../src/services/regulatoryEscalation.js';

const source = async (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8');

const finding = (status, overrides = {}) => ({
  rule_id: `${status}_RULE`,
  field: 'MRP',
  status,
  reason: `${status} deterministic reason`,
  source_reference: `${status} stored legal reference`,
  evidence_ids: [`${status.toLowerCase()}-evidence`],
  capture_ids: ['capture-back'],
  ...overrides,
});

const session = ({ lifecycle = 'FINALIZED', rules = [], food = [], visual = [] } = {}) => ({
  inspection_id: 'inspection-reference-1',
  lifecycle_status: lifecycle,
  rule_evaluations: rules,
  food_label_evaluations: food,
  visual_rule_evaluations: visual,
  aggregated_candidates: [
    { field: 'COMMON_GENERIC_NAME', status: 'DETECTED', raw_value: 'Toor Dal', evidence_ids: [], capture_ids: [] },
    { field: 'BRAND', status: 'DETECTED', raw_value: 'TATA sampann', evidence_ids: [], capture_ids: [] },
    { field: 'MRP', status: 'DETECTED', raw_value: 'MRP ₹90', evidence_ids: ['fail-evidence'], capture_ids: ['capture-back'] },
  ],
  captures: [{ capture_id: 'capture-back', view_id: 'BACK', field_candidates: [] }],
});

test('finalized inspection with at least one deterministic FAIL enables escalation', async () => {
  assert.equal(isRegulatoryEscalationAvailable(session({ rules: [finding('FAIL')] })), true);
  const inspectionPage = await source('pages/MultiViewInspection.jsx');
  assert.match(inspectionPage, /isRegulatoryEscalationAvailable\(session\)/);
  assert.match(inspectionPage, /regulatoryEscalationAvailable && \(/);
  assert.match(inspectionPage, /Report Non-Compliance/);
});

test('finalized inspection with PASS only does not enable escalation', () => {
  assert.equal(isRegulatoryEscalationAvailable(session({ rules: [finding('PASS')] })), false);
});

test('finalized inspection with REVIEW_REQUIRED only does not enable escalation', () => {
  assert.equal(isRegulatoryEscalationAvailable(session({ rules: [finding('REVIEW_REQUIRED')] })), false);
});

test('finalized inspection with NOT_APPLICABLE only does not enable escalation', () => {
  assert.equal(isRegulatoryEscalationAvailable(session({ rules: [finding('NOT_APPLICABLE')] })), false);
});

test('non-finalized inspection with FAIL does not enable escalation', () => {
  assert.equal(isRegulatoryEscalationAvailable(session({ lifecycle: 'READY_FOR_REVIEW', rules: [finding('FAIL')] })), false);
});

test('empty external portal configuration renders the safe configuration message', async () => {
  const page = await source('pages/PrepareCase.jsx');
  assert.match(page, /External complaint portal is not configured\./);
  assert.match(page, /disabled=\{!portalConfigured\}/);
  assert.match(page, /if \(portalConfigured\) setShowPortalConfirmation\(true\)/);
});

test('configured external portal opens only after explicit officer confirmation', async () => {
  const page = await source('pages/PrepareCase.jsx');
  const requestHandler = page.slice(
    page.indexOf('const handleOpenPortalRequest'),
    page.indexOf('const handleConfirmedPortalHandoff'),
  );
  const confirmedHandler = page.slice(
    page.indexOf('const handleConfirmedPortalHandoff'),
    page.indexOf('if (loading)'),
  );
  assert.doesNotMatch(requestHandler, /window\.open/);
  assert.match(requestHandler, /setShowPortalConfirmation\(true\)/);
  assert.match(confirmedHandler, /window\.open\(externalPortalUrl, '_blank', 'noopener,noreferrer'\)/);
  assert.match(page, /showPortalConfirmation &&/);
  assert.match(page, /Confirm and open portal/);
});

test('case preparation keeps the summary read-only and officer notes separate in the export', async () => {
  const page = await source('pages/PrepareCase.jsx');
  assert.match(page, /<textarea id="complaint-summary"[^>]*value=\{complaintDraft\}[^>]*readOnly/);
  assert.match(page, /<textarea id="officer-notes"[^>]*value=\{officerNotes\}/);
  assert.match(page, /complaint_draft: complaintDraft,\s*officer_notes: officerNotes/);
  assert.match(page, /DRISHTI has not submitted a complaint/);
});

test('each confirmed finding retains its evidence and accessible technical details', async () => {
  const page = await source('pages/PrepareCase.jsx');
  assert.match(page, /allViolations\.map\(/);
  for (const field of ['legalReference', 'reason', 'observedValue', 'sourceViews', 'evidenceIds']) {
    assert.ok(page.includes(`presentation.${field}`));
  }
  assert.match(page, /aria-expanded=\{isTechOpen\} aria-controls=/);
  assert.match(page, /hidden=\{!isTechOpen\}/);
});

test('complaint summary contains only stored deterministic FAIL findings', () => {
  const fail = finding('FAIL');
  const pass = finding('PASS');
  const review = finding('REVIEW_REQUIRED');
  const notApplicable = finding('NOT_APPLICABLE');
  const data = session({ rules: [fail, pass, review, notApplicable] });
  const failures = getConfirmedFailFindings(data);
  const summary = buildRegulatoryEscalationSummary(data);

  assert.equal(failures.length, 1);
  assert.match(summary, /FAIL stored legal reference/);
  assert.match(summary, /FAIL deterministic reason/);
  assert.match(summary, /fail-evidence/);
  assert.match(summary, /MRP ₹90/);
  assert.doesNotMatch(summary, /PASS stored legal reference|PASS deterministic reason/);
  assert.doesNotMatch(summary, /REVIEW_REQUIRED stored legal reference|REVIEW_REQUIRED deterministic reason/);
  assert.doesNotMatch(summary, /NOT_APPLICABLE stored legal reference|NOT_APPLICABLE deterministic reason/);
});

test('finalized finding uses its preserved deterministic value when aggregate lookup is unavailable', () => {
  const data = session({ rules: [] });
  data.aggregated_candidates = data.aggregated_candidates.filter((candidate) => candidate.field !== 'MRP');
  data.report_snapshot = {
    declaration_findings: [finding('FAIL', { evaluated_value: ['MRP Rs 137 plus GST'] })],
    food_label_findings: [],
    visual_compliance_findings: [],
  };

  const summary = buildRegulatoryEscalationSummary(data);

  assert.match(summary, /MRP Rs 137 plus GST/);
  assert.doesNotMatch(summary, /No observed value recorded/);
});

test('finalized escalation identity uses immutable finalized declarations over stale live values', () => {
  const data = session({ rules: [] });
  data.aggregated_candidates = [
    { field: 'COMMON_GENERIC_NAME', status: 'DETECTED', raw_value: 'Stale machine product' },
    { field: 'BRAND_NAME', status: 'DETECTED', raw_value: 'Stale machine brand' },
  ];
  data.report_snapshot = {
    declaration_findings: [],
    food_label_findings: [],
    visual_compliance_findings: [],
    extracted_evidence: [
      { field: 'COMMON_GENERIC_NAME', status: 'DETECTED', raw_value: 'Confirmed final product' },
      { field: 'BRAND_NAME', status: 'DETECTED', raw_value: 'Confirmed final brand' },
    ],
  };

  assert.deepEqual(getProductIdentity(data), {
    product: 'Confirmed final product',
    brand: 'Confirmed final brand',
  });
});

test('finding source views follow exact supporting evidence, not unrelated same-field captures', () => {
  const data = session({ rules: [] });
  data.aggregated_candidates = [{
    field: 'FSSAI_LICENCE',
    status: 'REVIEW_REQUIRED',
    evidence_ids: ['front-context', 'back-failure'],
    capture_ids: ['capture-front', 'capture-back'],
  }];
  data.captures = [
    {
      capture_id: 'capture-front',
      view_id: 'FRONT',
      field_candidates: [{ field: 'FSSAI_LICENCE', evidence_ids: ['front-context'] }],
    },
    {
      capture_id: 'capture-back',
      view_id: 'BACK',
      field_candidates: [{ field: 'FSSAI_LICENCE', evidence_ids: ['back-failure'] }],
    },
  ];

  const backOnly = getFindingPresentation(data, finding('FAIL', {
    field: 'FSSAI_LICENCE',
    evidence_ids: ['back-failure'],
    capture_ids: ['capture-front', 'capture-back'],
  }));
  const frontOnly = getFindingPresentation(data, finding('FAIL', {
    field: 'FSSAI_LICENCE',
    evidence_ids: ['front-context'],
    capture_ids: ['capture-front', 'capture-back'],
  }));
  const both = getFindingPresentation(data, finding('FAIL', {
    field: 'FSSAI_LICENCE',
    evidence_ids: ['front-context', 'back-failure'],
    capture_ids: ['capture-front', 'capture-back'],
  }));

  assert.deepEqual(backOnly.sourceViews, ['BACK']);
  assert.deepEqual(frontOnly.sourceViews, ['FRONT']);
  assert.deepEqual(both.sourceViews, ['FRONT', 'BACK']);
});
