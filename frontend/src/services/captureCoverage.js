// Advisory only. A saved view is not proof of full package coverage.
function warnings(capture) {
  const issues = new Set()
  const visual = capture.visual_assessment
  if (capture.pipeline_status === 'FAILED') {
    issues.add('Text processing failed.')
  } else if (capture.pipeline_status === 'OCR_SUCCESS_NO_TEXT' || visual?.total_detected_lines === 0) {
    issues.add('No readable text was detected.')
  }
  if (capture.status === 'RETAKE_RECOMMENDED' ||
      capture.quality_assessment?.quality_status === 'RETAKE_RECOMMENDED') {
    issues.add('Image quality is low. Check focus and lighting.')
  }
  let clipped = false
  for (const item of visual?.assessments ?? []) {
    const field = item.field.replaceAll('_', ' ')
    const metrics = item.readability?.quality_metrics
    if (Number.isFinite(metrics?.region_min_luma_span) && metrics.region_min_luma_span < 24) {
      const issue = metrics.region_p05 >= 230 ? 'possible washout'
        : metrics.region_p95 <= 35 ? 'very dark print area' : 'low local contrast'
      issues.add(`${field} — ${issue}. Check under even lighting.`)
    }
    if (item.readability?.is_clipped) {
      clipped = true
      issues.add(`${field} may be cut off.`)
    } else if (item.technical_status === 'NEEDS_RECAPTURE' || (item.readability?.ocr_confidence ?? 1) < 0.8) {
      issues.add(`Check the printed ${field} against the photograph.`)
    }
  }
  if (!clipped && visual?.has_clipped_declarations) issues.add('Label text may be cut off.')
  if (!issues.size && visual?.overall_visual_status === 'NEEDS_RECAPTURE') {
    issues.add('The visual check recommends a clearer photograph.')
  }
  if (!visual && !issues.size) issues.add('Visual checks unavailable. Verify the photograph manually.')
  return [...issues].sort()
}

export function sourceCapture(captures, viewId, captureId, evidenceIds = []) {
  const group = captures.filter(c => c.view_id === viewId)
  if (captureId) return group.find(c => c.capture_id === captureId)
  if (evidenceIds.length) {
    const matches = group.filter(c => c.visual_assessment?.assessments?.some(
      a => a.evidence_ids?.some(id => evidenceIds.includes(id))
    ))
    if (matches.length === 1) return matches[0]
  }
  return group.at(-1)
}

export function captureCoverage(views, captures) {
  const byView = new Map(views.map(view => [view.view_id, []]))
  const sources = new Map()
  for (const capture of captures) {
    const group = byView.get(capture.view_id)
    if (!group) continue
    group.push(capture)
    const hash = capture.image_sha256
    if (!hash) continue
    if (!sources.has(hash)) sources.set(hash, new Set())
    sources.get(hash).add(capture.view_id)
  }
  const hasDistinctPhoto = new Set()
  for (const [id, group] of byView) {
    if (group.some(c => sources.get(c.image_sha256)?.size === 1 && !warnings(c).length)) {
      hasDistinctPhoto.add(id)
    }
  }
  return views.flatMap(view => {
    const group = byView.get(view.view_id)
    if (!group.length) return []
    const alternatives = group.map(capture => {
      const issues = warnings(capture)
      if (!capture.image_sha256) issues.push('Image identity unavailable. Verify the side manually.')
      else if ([...sources.get(capture.image_sha256)].some(id =>
        id !== view.view_id && !hasDistinctPhoto.has(id)
      )) {
        issues.push('The same photograph is saved for another side.')
      }
      return issues
    })
    // A distinct, clear retake resolves the coverage prompt regardless of retrieval order.
    if (alternatives.some(issues => !issues.length)) return []
    return [{ view, issues: [...new Set(alternatives.flat())].sort() }]
  })
}
