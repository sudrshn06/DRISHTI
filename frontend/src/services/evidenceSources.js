// Keep source photos distinct even when several were taken on the same side.
export function evidenceSources(candidate, captures, views = []) {
  const evidence = new Set(candidate.evidence_ids || [])
  const linked = new Set(candidate.capture_ids || [])
  return captures.flatMap(capture => {
    const ids = new Set()
    for (const region of capture.visual_assessment?.assessments || []) {
      if (region.field !== candidate.field || !region.polygons?.length) continue
      for (const id of region.evidence_ids || []) {
        if (evidence.has(id)) ids.add(id)
      }
    }
    if (linked.size ? !linked.has(capture.capture_id) : !ids.size) return []
    const label = views.find(v => v.view_id === capture.view_id)?.display_name
      || capture.view_id.replaceAll('_', ' ')
    const siblings = captures.filter(c => c.view_id === capture.view_id)
    return [{
      captureId: capture.capture_id, viewId: capture.view_id, ids: [...ids],
      label: siblings.length > 1 ? label + ' ' + (siblings.indexOf(capture) + 1) : label,
    }]
  })
}
