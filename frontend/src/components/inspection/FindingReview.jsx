import DeclarationEvidence from './DeclarationEvidence';
import { getFieldLabel } from '../../services/declarationLabel';

export default function FindingReview({ findings, captures, views, onLocate }) {
  const failures = findings.filter(item => item.status === 'FAIL');
  const reviews = findings.filter(item => item.status === 'REVIEW_REQUIRED');
  if (!failures.length && !reviews.length) return null;

  return (
    <section className="portal-card finding-review" aria-label="Statutory findings requiring attention">
      {[...failures, ...reviews].map((item, index) => {
        const label = getFieldLabel(item) || (item.field || item.rule_id).replaceAll('_', ' ');
        const failed = item.status === 'FAIL';
        return (
          <article key={`${item.rule_id}-${index}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{label}</h3>
              <span className={`status-badge ${failed ? 'status-violation' : 'status-review'}`}>
                {failed ? 'Non-compliant' : 'Review required'}
              </span>
            </div>
            <p className="mt-2 text-sm leading-6">{item.reason}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              {item.source_reference || item.legal_reference || item.rule_id}
            </p>
            <DeclarationEvidence candidate={item} label={label} captures={captures} views={views} onLocate={onLocate} />
          </article>
        );
      })}
    </section>
  );
}
