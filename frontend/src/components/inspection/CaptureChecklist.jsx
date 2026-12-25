import { Camera, CheckCircle2, Lock, RefreshCw } from 'lucide-react';

export default function CaptureChecklist({
  views, session, requiredViews, uniqueCapturedRequired, coverageWarnings,
  activeViewId, isFinalized, pendingUploads, uploadingView, isOnline,
  handleRetryUpload, handleFileSelection, openView,
}) {
  const nextMissing = requiredViews.find(view =>
    !session.captures.some(capture => capture.view_id === view.view_id));
  const visible = views.filter(view => view.required || pendingUploads[view.view_id]
    || session.captures.some(capture => capture.view_id === view.view_id));
  const optional = views.filter(view => !visible.includes(view));

  function renderView(view) {
    const capturesForView = session.captures.filter(c => c.view_id === view.view_id);
    const latestCapture = capturesForView[capturesForView.length - 1];
    const isCurrentActive = view.view_id === activeViewId;
    const optionalCapture = !view.required && !isFinalized;

    return (
      <div
        key={view.view_id}
        className={`border rounded-lg px-3 py-1.5 transition-colors ${
          isCurrentActive
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/20'
            : latestCapture
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/30'
            : 'border-dashed border-slate-300 dark:border-slate-700'
        }`}
      >
        <div className={optionalCapture ? 'flex h-full flex-col gap-2' : 'flex flex-wrap items-center justify-between gap-2'}>
          <div className="flex items-center gap-2.5 min-w-0">
            {latestCapture ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
            ) : (
              <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 border-dashed shrink-0" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <button type="button" aria-pressed={isCurrentActive} className="min-h-11 text-left text-xs font-semibold"
                  onClick={() => { openView(view.view_id); }}>
                  {view.display_name}
                </button>
                {!view.required && <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1.5 py-0.2 rounded-full">Optional</span>}
              </div>
            </div>
          </div>

          <div className={optionalCapture ? 'mt-auto flex flex-col items-start gap-2 [&>label]:w-32 [&>label]:justify-center' : 'flex flex-wrap items-center gap-2'}>
            {pendingUploads[view.view_id] && (
              <button
                type="button"
                onClick={() => handleRetryUpload(view.view_id)}
                disabled={!isOnline || uploadingView === view.view_id}
                className="min-h-10 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Retry photograph
              </button>
            )}
            {isFinalized ? (
              <span className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {latestCapture ? <><Lock size={12} /> Captured · Locked</> : 'Not captured'}
              </span>
            ) : (
              <label className={`flex min-h-10 cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${latestCapture ? 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}>
                {uploadingView === view.view_id ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : latestCapture ? (
                  <><Camera className="w-3.5 h-3.5" /> Take again</>
                ) : (
                  <><Camera className="w-3.5 h-3.5" /> Take photo</>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  aria-label={`Take photograph — ${view.display_name}`}
                  className="sr-only"
                  onChange={(event) => handleFileSelection(view.view_id, event)}
                  disabled={uploadingView === view.view_id || isFinalized}
                />
              </label>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="portal-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="civic-section-title text-lg font-extrabold tracking-tight text-[#102a43] dark:text-slate-100">{isFinalized ? 'Photograph coverage' : 'Photograph package sides'}</h2>
        <div className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-400">
          {uniqueCapturedRequired} of {requiredViews.length} requested sides photographed
        </div>
      </div>

      {!isFinalized && session.capture_status !== 'COMPLETE_EVIDENCE_CAPTURE' && (
        <div className="mb-4 p-3.5 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-lg text-xs leading-relaxed flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Photograph the requested sides. Information that cannot be read clearly will be sent for officer review, not treated as missing.</span>
          </div>
          {nextMissing && (
            <button
              type="button"
              onClick={() => openView(nextMissing.view_id)}
              className="px-2.5 py-1 bg-amber-800 hover:bg-amber-900 text-white font-bold rounded text-[11px] shrink-0 cursor-pointer shadow-sm"
            >
              Go to {nextMissing.display_name}
            </button>
          )}
        </div>
      )}

      {!isFinalized && (
        <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2 mb-6">
          <div
            className={`h-2 rounded-full transition-all duration-300 ${session.capture_status === 'COMPLETE_EVIDENCE_CAPTURE' ? 'bg-emerald-500' : 'bg-indigo-600'}`}
            style={{ width: `${(uniqueCapturedRequired / Math.max(1, requiredViews.length)) * 100}%` }}
          ></div>
        </div>
      )}
      {!isFinalized && <p className="mb-3 text-xs leading-5">Check the sides, ends and folds for more declarations. Rotate curved packs for overlapping views and photograph each labelled insert, tag or component separately.</p>}
      {coverageWarnings.length > 0 && (
        <section aria-label="Photograph review" aria-live="polite" className="mb-4 rounded-lg border border-amber-300 p-3 text-xs leading-5">
          <h3 className="font-semibold">Check photograph coverage</h3>
          <ul className="my-1 space-y-1">
            {coverageWarnings.map(({ view, issues }) => (
              <li key={view.view_id}><strong>{view.display_name}</strong> — {issues.join(' ')}</li>
            ))}
          </ul>
          {!isFinalized && <p>Use the camera control for the affected side to add a clear, separate photograph.</p>}
          <p>These checks do not establish that a declaration is missing.</p>
        </section>
      )}
      {isFinalized ? (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Recorded sides</summary>
          <div className="capture-list">{visible.map(renderView)}</div>
        </details>
      ) : <div className="capture-list">{visible.map(renderView)}</div>}
      {!isFinalized && optional.length > 0 && (
        <details className="mt-3 border-t">
          <summary className="min-h-12 cursor-pointer py-3 text-sm font-semibold text-teal-800">
            Additional package sides ({optional.length})
          </summary>
          <div className="capture-list">{optional.map(renderView)}</div>
        </details>
      )}
    </div>
  );
}
