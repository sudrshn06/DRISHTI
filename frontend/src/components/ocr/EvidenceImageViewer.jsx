import { useState } from 'react';
import { Camera, AlertCircle, CheckCircle2, EyeOff } from 'lucide-react';
import EvidenceOverlay from './EvidenceOverlay';
import { sourceCapture } from '../../services/captureCoverage';

// The raster and SVG share one sized canvas. A new source remounts at fit.
function PhotoViewport({ src, label, children }) {
  const [scale, setScale] = useState(1);
  const [ratio, setRatio] = useState(null);
  return (
    <div className="photo-viewport">
      <div className="photo-scroll" role="region" tabIndex={0}
        aria-label={`${label} photograph. Zoom in and use arrow keys or swipe to pan.`}>
        <div className="photo-canvas" style={{ '--scale': scale, '--ratio': ratio }}>
          <img src={src} alt={`${label} Package View`}
            onLoad={({ currentTarget }) => setRatio(currentTarget.naturalWidth / currentTarget.naturalHeight)} />
          {children}
        </div>
      </div>
      <div className="photo-tools" role="group" aria-label="Photograph magnification">
        <button type="button" aria-label="Zoom out" disabled={scale === 1} onClick={() => setScale(scale - 0.5)}>−</button>
        <output aria-label="Zoom level">{scale * 100}%</output>
        <button type="button" aria-label="Zoom in" disabled={scale === 4} onClick={() => setScale(scale + 0.5)}>+</button>
        <button type="button" disabled={scale === 1} onClick={() => setScale(1)}>Reset</button>
      </div>
    </div>
  );
}

/**
 * EvidenceImageViewer handles multi-view image rendering, overlay alignment,
 * and view-switching synchronization for inspector evidence examination.
 */
export const EvidenceImageViewer = ({
  views = [],
  captures = [],
  activeViewId = 'FRONT',
  sourceId = null,
  onSelectView = null,
  onReturn = null,
  selectedEvidenceIds = [],
  selectedFinding = null,
  selectedFieldName = null,
  imageUrls = {},
  imageLoadStates = {},
  onRetryImage = null,
  onUploadCapture = null,
  isUploading = false,
  onSelectEvidence = null
}) => {
  const handleFileSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onUploadCapture(activeViewId, file);
  };

  const capturesForActiveView = captures.filter((c) => c.view_id === activeViewId);
  const activeCapture = sourceCapture(captures, activeViewId, sourceId, selectedEvidenceIds);

  const activeViewConfig = views.find((v) => v.view_id === activeViewId);
  const imageUrl = activeCapture
    ? imageUrls[activeCapture.capture_id]
    : sourceId ? null : imageUrls[activeViewId] || null;
  const imageLoadState = activeCapture ? imageLoadStates[activeCapture.capture_id] : null;

  const visualSummary = activeCapture?.visual_assessment;
  const imageWidth = visualSummary?.image_width || 1000;
  const imageHeight = visualSummary?.image_height || 1000;

  const selectedEvidenceSet = new Set(selectedEvidenceIds || []);
  const matchingAssessment = visualSummary?.assessments?.find((a) =>
    a.evidence_ids?.some((id) => selectedEvidenceSet.has(id))
  );
  const hasGeometry = matchingAssessment && matchingAssessment.polygons && matchingAssessment.polygons.length > 0;

  return (
    <div id="source-photograph" role="region" tabIndex={-1}
      aria-label={`Supporting photograph — ${activeViewConfig?.display_name || activeViewId}`}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_30px_rgba(16,42,67,0.07)] dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto pr-2">
          {views.map((v) => {
            const hasCapture = captures.some((c) => c.view_id === v.view_id);
            const isActive = v.view_id === activeViewId;

            return (
              <button
                key={v.view_id}
                aria-pressed={isActive}
                onClick={() => onSelectView && onSelectView(v.view_id)}
                className={`flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#102a43] text-white shadow-sm'
                    : hasCapture
                      ? 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      : 'text-slate-600 hover:bg-white hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                }`}
              >
                {hasCapture && <CheckCircle2 className={`h-3.5 w-3.5 ${isActive ? 'text-emerald-300' : 'text-emerald-500'}`} />}
                <span>{v.display_name}</span>
                {!v.required && <span className="text-[11px]">optional</span>}
              </button>
            );
          })}
        </div>
      </div>

      {onReturn && (
        <button type="button" className="w-full border-t px-4 text-left text-sm font-semibold text-teal-800" onClick={onReturn}>
          ← Return to review
        </button>
      )}
      <div className="relative flex min-h-[240px] min-w-0 items-center justify-center bg-[#0b1724] p-2">
        {imageUrl ? (
          <PhotoViewport key={imageUrl} src={imageUrl} label={activeViewConfig?.display_name || activeViewId}>
            <EvidenceOverlay
              width={imageWidth}
              height={imageHeight}
              assessments={visualSummary?.assessments || []}
              findings={visualSummary?.findings || []}
              selectedEvidenceIds={selectedEvidenceIds}
              selectedFinding={selectedFinding}
              onSelectEvidence={onSelectEvidence}
            />
          </PhotoViewport>
        ) : activeCapture ? (
          <div className="max-w-md space-y-4 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-slate-300 ring-1 ring-white/10">
              {imageLoadState === 'unavailable'
                ? <AlertCircle className="h-6 w-6" />
                : <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-500 border-t-white" />}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-100">{imageLoadState === 'unavailable' ? 'Could not load the saved photograph' : 'Loading saved photograph…'}</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">{imageLoadState === 'unavailable' ? 'Check the connection and try again.' : 'The inspection record remains available while the photograph is retrieved.'}</p>
            </div>
            {imageLoadState === 'unavailable' && onRetryImage && (
              <button type="button" onClick={() => onRetryImage(activeCapture)} className="min-h-12 rounded-xl bg-[#087f83] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#066f73]">Retry photograph</button>
            )}
          </div>
        ) : (
          <div className="max-w-md space-y-4 p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 text-slate-300 ring-1 ring-white/10">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-200">{sourceId ? 'Source photograph unavailable' : activeViewConfig?.display_name || activeViewId}</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">Keep the label flat, well lit, sharp, and fully inside the frame.</p>
            </div>
            {onUploadCapture && !sourceId && (
              <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#087f83] px-5 py-3 text-sm font-extrabold text-white shadow transition-colors hover:bg-[#066f73]">
                <Camera className="h-4 w-4" />
                <span>Take {activeViewConfig?.display_name} photograph</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={handleFileSelection}
                  disabled={isUploading}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {capturesForActiveView.length > 1 && (
        <label className="flex items-center gap-2 p-3 text-xs">Source photograph
          <select className="rounded border p-2 dark:bg-slate-800" value={activeCapture?.capture_id ?? ''}
            onChange={event => onSelectEvidence?.([], event.target.value, activeViewId)}>
            {!activeCapture && <option value="">Choose photograph</option>}
            {capturesForActiveView.map((c, i) => <option key={c.capture_id} value={c.capture_id}>{i + 1} · {c.capture_id.slice(0, 8)}</option>)}
          </select>
        </label>
      )}
      {visualSummary?.findings?.length > 0 && (
        <details className="border-t p-3 text-xs leading-5">
          <summary className="cursor-pointer font-semibold">Visual checks for this photograph</summary>
          <p>Image measurements guide review. Verify physical size and placement on the package.</p>
          {visualSummary.findings.map(f => (
            <div key={f.finding_id} className="mt-2 border-t pt-2">
              <strong>{[f.field, f.check_type].filter(Boolean).join(' · ').replaceAll('_', ' ')}</strong>
              <p>{f.reason}</p>
              {f.limitations && <p>{f.limitations}</p>}
              {f.evidence_ids?.length > 0 && f.capture_id === activeCapture.capture_id && (
                <button type="button" className="min-h-10 font-semibold underline"
                  onClick={() => onSelectEvidence?.(f.evidence_ids, f.capture_id, activeViewId, f, f.field)}>
                  Locate evidence
                </button>
              )}
            </div>
          ))}
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {activeCapture ? (() => {
            const isAcceptable = activeCapture.status === 'ACCEPTABLE' || activeCapture.status === 'ACCEPTED';
            const isReview = activeCapture.status === 'NEEDS_REVIEW'
              || activeCapture.status === 'RECAPTURE_RECOMMENDED'
              || activeCapture.status === 'RETAKE_RECOMMENDED';
            const badgeClass = isAcceptable
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : isReview
                ? 'border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300';

            return (
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-bold ${badgeClass}`}>
                {isAcceptable ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                {isAcceptable ? 'Photograph saved' : isReview ? 'Another photograph recommended' : 'Photograph needs attention'}
              </span>
            );
          })() : imageUrl ? (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">Waiting to upload — not yet saved</span>
          ) : (
            <span className="font-medium text-slate-400">Photograph not yet taken</span>
          )}

          {selectedFieldName && (
            <span className="font-medium text-slate-600 dark:text-slate-300">Target: <span className="font-bold text-[#087f83]">{selectedFieldName ? selectedFieldName.replace(/_/g, ' ') : 'Declaration'}</span></span>
          )}
        </div>

        {selectedFieldName && !hasGeometry && (
          <div className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            <EyeOff className="h-3 w-3" />
            <span>Supporting location could not be shown</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default EvidenceImageViewer;
