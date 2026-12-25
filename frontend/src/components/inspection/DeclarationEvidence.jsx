import { Image as Photo } from 'lucide-react';
import { evidenceSources } from '../../services/evidenceSources';

export default function DeclarationEvidence({ candidate, label, captures, views, onLocate }) {
  const sources = evidenceSources(candidate, captures, views);
  if (!sources.length) {
    return <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">No linked photograph</p>;
  }
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {sources.map(source => {
        const action = source.ids.length ? 'Show region' : 'View photo';
        return (
          <button type="button" key={source.captureId}
            aria-label={`${action} — ${source.label} — ${label}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-700 px-3 text-left text-xs font-bold text-teal-800 dark:text-teal-200"
            onClick={(event) => onLocate(source.ids, source.captureId, source.viewId, candidate.field, event.currentTarget)}>
            <Photo size={16} aria-hidden /> {action} · {source.label}
          </button>
        );
      })}
    </div>
  );
}
