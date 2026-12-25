import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const source = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('history search advertises the expanded stored-field coverage', () => {
  const history = source('pages/InspectionHistory.jsx');
  assert.match(history, /Product, brand, business, barcode, reference or status/);
});

test('workspace omits historical references while the dedicated register remains available', () => {
  const inspection = source('pages/MultiViewInspection.jsx');
  assert.doesNotMatch(inspection, /Previous inspections|View historical record|getRelatedInspections|relatedInspections/);
  assert.doesNotMatch(source('services/api.js'), /\/related/);
  assert.match(source('pages/InspectionHistory.jsx'), /getInspectionHistory/);
  assert.match(inspection, /onBackToHistory/);
});
