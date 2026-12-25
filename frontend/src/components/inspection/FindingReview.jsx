import DeclarationEvidence from './DeclarationEvidence';
import { getFieldLabel } from '../../services/declarationLabel';
import { evidenceSources } from '../../services/evidenceSources';

const priority = { FAIL: 2, REVIEW_REQUIRED: 1 };

export default function FindingReview({ findings, captures, views, onLocate }) {
  const groups = new Map();
  for (const item of findings) {
    if (!priority[item.status]) continue;
    const key = item.field || item.rule_id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  if (!groups.size) return null;

  const ordered = [...groups.entries()].sort(([, a], [, b]) =>
    Math.max(...b.map(item => priority[item.status])) - Math.max(...a.map(item => priority[item.status]))
  );

  return (
    <section className="portal-card finding-review" aria-label="Statutory findings requiring attention">
      <h2 className="text-base font-bold">Findings needing attention</h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
        Grouped by declaration. Expand a declaration to read each legal check.
      </p>
      {ordered.map(([field, items]) => {
        const label = getFieldLabel(items[0]) || field.replaceAll('_', ' ');
        const failed = items.some(item => item.status === 'FAIL');
        const reasons = [...new Set(items.map(item => item.reason).filter(Boolean))];
        const linkedPhotos = [...items.flatMap(item => evidenceSources(item, captures, views))
          .reduce((byCapture, source) => {
            const existing = byCapture.get(source.captureId);
            byCapture.set(source.captureId, existing
              ? { ...existing, ids: [...new Set([...existing.ids, ...source.ids])] }
              : source);
            return byCapture;
          }, new Map()).values()];
        return (
          <article key={field}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{label}</h3>
              <span className={`status-badge ${failed ? 'status-violation' : 'status-review'}`}>
                {failed ? 'Non-compliant' : 'Review required'}
              </span>
            </div>
            {reasons[0] && <p className="mt-2 text-sm leading-6">{reasons[0]}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {linkedPhotos.length ? (
                <DeclarationEvidence candidate={items[0]} label={label} captures={captures} views={views} onLocate={onLocate} linkedSources={linkedPhotos} />
              ) : <span className="text-xs text-slate-600 dark:text-slate-300">No photo linked</span>}
              <details className="w-full text-xs text-slate-700 dark:text-slate-200">
                <summary className="min-h-11 cursor-pointer py-3 font-semibold">
                  Legal checks ({items.length})
                </summary>
                <ol className="mb-3 space-y-3 pl-5">
                  {items.map((item, index) => (
                    <li key={`${item.rule_id}-${index}`}>
                      <strong>{item.status === 'FAIL' ? 'Non-compliant' : 'Review required'}</strong>
                      {item.reason && <p className="mt-1">{item.reason}</p>}
                      <p className="mt-1 text-slate-600 dark:text-slate-300">
                        {item.source_reference || item.legal_reference || item.rule_id}
                      </p>
                      {(item.evidence_ids?.length || item.capture_ids?.length) ? (
                        <DeclarationEvidence candidate={item} label={label} captures={captures} views={views} onLocate={onLocate} />
                      ) : null}
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          </article>
        );
      })}
    </section>
  );
}
