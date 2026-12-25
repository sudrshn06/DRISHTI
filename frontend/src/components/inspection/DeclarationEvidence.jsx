import { Image as Photo } from 'lucide-react';
import { evidenceSources } from '../../services/evidenceSources';

export default function DeclarationEvidence({ candidate, label, captures, views, onLocate, linkedSources }) {
  const sources = linkedSources || evidenceSources(candidate, captures, views);
  if (!sources.length) return null;

  return (
    <details className="declaration-evidence text-xs text-teal-800 dark:text-teal-200">
      <summary className="min-h-11 cursor-pointer py-3 font-bold">
        Evidence · {sources.length} {sources.length === 1 ? 'photo' : 'photos'}
      </summary>
      <div className="mb-2 flex flex-wrap gap-2">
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
    </details>
  );
}
