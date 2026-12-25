import test from 'node:test'
import assert from 'node:assert/strict'
import { declarationRows, getFieldLabel, priorityFinding } from '../src/services/declarationLabel.js'

test('priority review retains source indices across filtered fields and repeated declarations', () => {
  const rows = Object.freeze([
    {field: 'UNKNOWN'},
    ...Array.from({length: 6}, () => ({ field: 'MRP', status: 'DETECTED' })),
    {field: 'MRP', status: 'REVIEW_REQUIRED'},
  ])
  const { attention, visible, extra } = declarationRows(rows)
  assert.deepEqual(attention.map(row => row.index), [7])
  assert.equal(attention[0].candidate, rows[7])
  assert.deepEqual(visible.map(row => row.index), [1, 2, 3, 4])
  assert.deepEqual(extra.map(row => row.index), [5, 6])
})

test('all review rows remain visible even beyond the ordinary five-row cutoff', () => {
  const items = Array.from({length: 7}, () => ({field:'NET_QUANTITY',status:'REVIEW_REQUIRED'}))
  assert.equal(declarationRows(items).attention.length, 7)
})

test('grouped checks show the reason and references of the highest priority stored finding', () => {
  const pass = {status:'PASS'}
  const review = {status:'REVIEW_REQUIRED'}
  const fail = {status:'FAIL', evidence_ids:['one'], reason:'Contradictory declaration'}
  assert.equal(priorityFinding(Object.freeze([pass, review, fail])), fail)
  assert.equal(priorityFinding([pass, review]), review)
  assert.equal(priorityFinding([]), null)
})

test('correction labels preserve the stated business role', () => {
  assert.equal(getFieldLabel({field:'MANUFACTURER_PACKER_IMPORTER', normalized_value:{role:'MARKETER'}}),
    'Business declaration — marketer')
})
