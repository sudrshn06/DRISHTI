import DeclarationEvidence from './DeclarationEvidence';
import { getFieldLabel } from '../../services/declarationLabel';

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
      <h2 className="px-4 pt-4 text-base font-bold">Findings needing attention</h2>
      <p className="mt-1 px-4 text-xs text-slate-600 dark:text-slate-300">
        Grouped by declaration. Expand a declaration to read each legal check.
      </p>
      {ordered.map(([field, items]) => {
        items.sort((a, b) => priority[b.status] - priority[a.status]);
        const label = getFieldLabel(items[0]) || field.replaceAll('_', ' ');
        const failed = items.some(item => item.status === 'FAIL');
        const reason = items.find(item => item.status === items[0].status && item.reason)?.reason;
        return (
          <article key={field}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{label}</h3>
              <span className={`status-badge ${failed ? 'status-violation' : 'status-review'}`}>
                {failed ? 'Non-compliant' : 'Review required'}
              </span>
            </div>
            {reason && <p className="mt-1 text-sm leading-5 [overflow-wrap:anywhere]">
              {reason.length > 150 ? reason.slice(0, 147).trimEnd() + '…' : reason}
            </p>}
            <details className="w-full text-xs text-slate-700 dark:text-slate-200">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">
                Legal checks ({items.length}) and evidence
              </summary>
              <ol className="mb-3 space-y-3 pl-3 leading-5 [overflow-wrap:anywhere]">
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
          </article>
        );
      })}
    </section>
  );
}
