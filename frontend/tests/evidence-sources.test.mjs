import test from 'node:test'
import assert from 'node:assert/strict'
import { evidenceSources } from '../src/services/evidenceSources.js'

const region = { field: 'mrp', evidence_ids: ['price', 'other'], polygons: [[[1, 2], [3, 2], [3, 4]]] }
const photo = (capture_id, assessment = region) => ({
  capture_id, view_id: 'BACK', visual_assessment: { assessments: [assessment] },
})
const candidate = { field: 'mrp', evidence_ids: ['price'], capture_ids: ['second'] }
const photos = [photo('first'), photo('second')]

test('same-side retakes link only the cited capture and matching evidence', () => {
  assert.deepEqual(evidenceSources(candidate, photos, [{ view_id: 'BACK', display_name: 'Back' }]), [
    { captureId: 'second', viewId: 'BACK', label: 'Back 2', ids: ['price'] },
  ])
})

test('missing geometry or unrelated evidence keeps a photo-only link', () => {
  for (const change of [{ polygons: [] }, { field: 'brand' }, { evidence_ids: ['other'] }]) {
    const [source] = evidenceSources(candidate, [photo('second', { ...region, ...change })])
    assert.equal(source.captureId, 'second')
    assert.deepEqual(source.ids, [])
  }
})

test('stale capture references cannot redirect to another photo', () => {
  assert.deepEqual(evidenceSources(candidate, [photos[0]]), [])
})

test('without capture references only a matching field and evidence region identifies a source', () => {
  const legacy = { ...candidate, capture_ids: [] }
  assert.equal(evidenceSources(legacy, [photos[0]])[0].captureId, 'first')
  assert.deepEqual(evidenceSources(legacy, [photo('first', { ...region, field: 'brand' })]), [])
})
