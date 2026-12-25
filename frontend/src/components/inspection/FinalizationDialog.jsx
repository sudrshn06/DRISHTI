import { AlertTriangle, CheckSquare, RefreshCw } from 'lucide-react';
import InspectionDialog from './InspectionDialog';

export default function FinalizationDialog({
  session, statutoryFindings, failCount, advisoryReviewCount, error, finalizing,
  reportApproved, setReportApproved, handleFinalize, onClose,
}) {
  return (
    <InspectionDialog titleId="finalize-report-title" busy={finalizing}
      onClose={onClose}>
      <div className="space-y-4 p-4 sm:p-6">
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 rounded-lg">
            <CheckSquare size={22} />
          </div>
          <div>
            <h3 id="finalize-report-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Review and finalize inspection report
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Confirm that you reviewed the package information, findings, photographs, and legal requirements.
            </p>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-900/50 rounded-lg p-3.5 text-xs space-y-2 border border-slate-200 dark:border-slate-700">
          <div className="flex justify-between">
            <span className="text-slate-500">Legal requirements checked:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">{statutoryFindings.length}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Non-compliant findings:</span>
            <span className={`font-semibold ${failCount > 0 ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
              {failCount}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Documented review / technical items:</span>
            <span className={`font-semibold ${advisoryReviewCount > 0 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-300'}`}>
              {advisoryReviewCount}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Package photographs:</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {session.capture_status === 'COMPLETE_EVIDENCE_CAPTURE' ? 'Requested sides photographed' : 'Additional photographs needed'}
            </span>
          </div>
        </div>

        {failCount > 0 && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" />
            <p>
              This inspection contains non-compliant findings. Finalizing will create a locked non-compliance report for officer review and follow-up.
            </p>
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Once finalized, the inspection is locked. Photographs and confirmed details cannot be changed.
        </p>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm dark:border-slate-600 dark:bg-slate-900/40">
          <input
            type="checkbox"
            checked={reportApproved}
            onChange={(event) => setReportApproved(event.target.checked)}
            className="mt-0.5 h-5 w-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <span className="font-medium text-slate-800 dark:text-slate-200">
            I have reviewed this inspection report and approve it for finalization.
          </span>
        </label>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={finalizing}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleFinalize}
            disabled={finalizing || !reportApproved}
            className="flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {finalizing ? <RefreshCw size={14} className="animate-spin" /> : <CheckSquare size={14} />}
            Approve and finalize report
          </button>
        </div>
      </div>
    </InspectionDialog>
  );
}
