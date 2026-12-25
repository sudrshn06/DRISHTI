import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Pencil } from 'lucide-react';

import DeclarationEvidence from './DeclarationEvidence';

import { declarationRows, getFieldLabel } from '../../services/declarationLabel';

function RecordedValue({ value }) {
  const text = String(value ?? '');
  if (text.length <= 90 && !text.includes('\n')) {
    return <p className="text-sm font-medium tabular-nums [overflow-wrap:anywhere]">{text}</p>;
  }
  return (
    <details className="text-sm [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-medium">{text.split('\n')[0].slice(0, 72)}… <span className="underline">Full text</span></summary>
      <p className="mt-2 whitespace-pre-wrap">{text}</p>
    </details>
  );
}

const formatValue = (candidate) => {
  if (candidate.status === 'REVIEW_REQUIRED') {
    return candidate.raw_value || 'Could not read this declaration clearly';
  }
  if (candidate.status === 'NOT_DETECTED') {
    return 'Not identified in the available photographs';
  }
  return candidate.raw_value || 'Please review the supporting photograph';
};

const PackageInformationCard = ({ session, views, onLocate, review, savingReview, onReviewed, onCorrect, isFinalized = false }) => {
  const { attention, visible, extra } = declarationRows(session.aggregated_candidates || []);
  const [sourceIndex, setSourceIndex] = useState(null);
  const rows = [...attention, ...visible, ...extra];
  const selected = rows.find(row => row.index === sourceIndex) || rows[0];
  const renderRow = ({ candidate, index }) => (
    <div key={index} className="declaration-row" data-review={candidate.status === 'REVIEW_REQUIRED'}>
      <div>
        <p className="text-sm font-bold">{getFieldLabel(candidate)}</p>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          {candidate.extraction_method === 'OFFICER_CONFIRMED' ? 'Officer-confirmed correction'
            : candidate.status === 'NOT_DETECTED' ? 'Not identified' : 'Machine observation'}
        </p>
      </div>
      <div className="min-w-0">
        {candidate.status === 'REVIEW_REQUIRED' && (
          <p className="mb-1 flex items-center gap-1 text-xs font-bold text-amber-800 dark:text-amber-300">
            <AlertTriangle aria-hidden size={16} /> {isFinalized ? 'Recorded for review' : 'Officer confirmation required'}
          </p>
        )}
        <RecordedValue value={formatValue(candidate)} />
      </div>
      {!isFinalized && (
        <button type="button" aria-label={`Correct ${getFieldLabel(candidate)}`} onClick={() => onCorrect(candidate, index)}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg border border-slate-300 px-3 text-sm font-semibold">
          <Pencil size={15} aria-hidden /> Correct
        </button>
      )}
    </div>
  );
  const reviewed = Boolean(review);
  const reviewTime = review?.reviewed_at
    ? new Date(review.reviewed_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : null;

  return (
    <section className="declaration-panel portal-card p-4" data-locked={isFinalized}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f6f5] text-[#087f83]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">Officer verification</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#102a43] dark:text-slate-100">
              {isFinalized ? 'Package information confirmed' : 'Package information detected'}
            </h2>
            {!isFinalized && (
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                Compare each detected value with the supporting photograph. Corrections preserve the original machine observation.
              </p>
            )}
          </div>
        </div>
        {reviewed && (
          <span className="inline-flex shrink-0 rounded border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 sm:inline-flex">
            Reviewed
          </span>
        )}
      </div>

      {!attention.length && !visible.length ? (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/25 dark:text-amber-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-bold">Declarations could not be read clearly.</p>
              <p className="mt-1 leading-6">Take another photograph where possible. Unreadable information is kept for officer review and is not treated as legally absent.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
          {attention.length > 0 && (
            <p className="bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              Flagged for review · {attention.length}
            </p>
          )}
          <div className="declaration-head" aria-hidden="true">
            <span>Declaration</span><span>Recorded value</span>{!isFinalized && <span>Officer action</span>}
          </div>
          {attention.map(renderRow)}
          {visible.map(renderRow)}
        </div>
      )}

      {extra.length > 0 && (
        <details className="mt-3 rounded-xl border border-slate-200 text-sm">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-bold">
            <ChevronDown size={16} aria-hidden /> View all detected information ({extra.length} more)
          </summary>
          {extra.map(renderRow)}
        </details>
      )}

      {selected && (
        <details className="declaration-sources mt-2 text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-bold">Supporting photographs</summary>
          <label className="block text-xs font-semibold">
            Declaration
            <select className="my-2 block min-h-11 w-full rounded border px-2 text-base"
              value={selected.index} onChange={event => setSourceIndex(Number(event.target.value))}>
              {rows.map(({ candidate, index }) => (
                <option key={index} value={index}>{getFieldLabel(candidate)}</option>
              ))}
            </select>
          </label>
          <DeclarationEvidence candidate={selected.candidate} label={getFieldLabel(selected.candidate)}
            captures={session.captures || []} views={views} onLocate={onLocate} />
        </details>
      )}

      {!isFinalized && (
        <button
          type="button"
          onClick={onReviewed}
          disabled={reviewed || savingReview}
          className={`mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition-colors ${
            reviewed
              ? 'cursor-default border border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-[#102a43] text-white shadow-sm hover:bg-[#163a5f] disabled:opacity-60'
          }`}
        >
          <CheckCircle2 className="h-5 w-5" />
          {reviewed
            ? 'Package information reviewed'
            : savingReview
              ? 'Saving your confirmation…'
              : attention.length + visible.length > 0
                ? 'Confirm package information'
                : 'Continue with officer review'}
        </button>
      )}

      {reviewed && (
        <p className="mt-3 text-center text-xs leading-5 text-slate-500 dark:text-slate-400">
          Confirmed by {review.reviewed_by_username}{reviewTime ? ` on ${reviewTime}` : ''}.
          {isFinalized ? ' The finalized package record is immutable.' : ' A new photograph or correction will require review again.'}
        </p>
      )}
    </section>
  );
};

export default PackageInformationCard;
