import test from 'node:test'
import assert from 'node:assert/strict'
import { captureCoverage, sourceCapture } from '../src/services/captureCoverage.js'

const views = ['FRONT', 'BACK'].map(view_id => ({ view_id }))
const photo = (view_id, image_sha256, extra = {}) => ({
  view_id, image_sha256, visual_assessment: { total_detected_lines: 3 }, ...extra
})
const front = photo('FRONT', 'a')
const duplicate = photo('BACK', 'a')

test('overlay selection stays on the source after a retake or a side change', () => {
  const first = {...front, capture_id:'first', visual_assessment:{assessments:[{evidence_ids:['e']}]}}
  const second = {...front, capture_id:'second'}
  assert.equal(sourceCapture([first,second], 'FRONT', 'first'), first)
  assert.equal(sourceCapture([first,second], 'FRONT', null, ['e']), first)
  assert.equal(sourceCapture([first,second], 'FRONT', null), second)
  assert.equal(sourceCapture([first,second], 'BACK', 'first'), undefined)
})

test('local lighting warnings use measured regions, including optional surfaces', () => {
  for (const [level, expected] of [[240,/washout/],[20,/dark/],[125,/contrast/]]) {
    const metrics = {region_min_luma_span:10, region_p05:level, region_p95:level+10}
    const capture = photo('SEAM', 'b', {visual_assessment:{assessments:[
      {field:'MRP', readability:{quality_metrics:metrics}}
    ]}})
    const [result] = captureCoverage([...views, {view_id:'SEAM'}], [capture])
    assert.match(result.issues.join(), expected)
  }
})

test('flags reused images across sides, not repeats on one side', () => {
  assert.deepEqual(captureCoverage(views, [front, front]), [])
  const result = captureCoverage(views, [front, duplicate])
  assert.equal(result.length, 2)
  assert.match(result[0].issues.join(), /same photograph/)
})

test('a clear distinct retake resolves the duplicate in either order', () => {
  const captures = [front, duplicate, photo('BACK', 'b')]
  assert.deepEqual(captureCoverage(views, captures), [])
  assert.deepEqual(captureCoverage(views, captures.reverse()), [])
  assert.equal(captureCoverage(views, [front, duplicate, photo('BACK', 'b', {pipeline_status:'FAILED'})]).length, 2)
})

test('names clipped and low confidence fields without changing findings', () => {
  const capture = photo('FRONT', 'a', {visual_assessment: {
    assessments: [
      {field:'MRP', readability:{is_clipped:true}},
      {field:'NET_QUANTITY', readability:{ocr_confidence:0.72}},
      {field:'BRAND', readability:{ocr_confidence:0.8}}
    ]
  }})
  const original = structuredClone(capture)
  const [result] = captureCoverage(views, [capture])
  assert.equal(result.issues.length, 2)
  assert.match(result.issues.join(), /MRP may be cut off/)
  assert.match(result.issues.join(), /NET QUANTITY/)
  assert.deepEqual(capture, original)
})

test('no text, poor quality and legacy missing metadata prompt manual review', () => {
  for (const capture of [
    photo('BACK', 'a', {pipeline_status:'OCR_SUCCESS_NO_TEXT'}),
    photo('BACK', 'a', {quality_assessment:{quality_status:'RETAKE_RECOMMENDED'}}),
    {view_id:'BACK'}
  ]) assert.equal(captureCoverage(views, [capture]).length, 1)
})
