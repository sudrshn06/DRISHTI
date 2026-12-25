import { ArrowLeft, CheckSquare, Download, FileText, Lock, ShieldCheck } from 'lucide-react';
import { downloadReportDocx, downloadReportPdf } from '../../services/api';
import InspectionProgress from './InspectionProgress';

export default function InspectionHeader({
  currentBadge, isFinalized, session, productClass, onBackToHistory,
  canFinalize, readyToReviewReport, packageInfoReviewed, openFinalizeDialog,
  steps, onJump, hasAnalysis,
}) {
  return (
    <header className="inspection-heading portal-card">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#e8f6f5] dark:bg-teal-950/40 text-[#087f83] dark:text-teal-400 rounded-[8px] border border-[#bfd3e2] dark:border-teal-800">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="civic-section-title text-lg font-extrabold tracking-tight text-[#102a43] dark:text-slate-100">
                Inspection Record
              </h1>
              <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${currentBadge.bg} ${currentBadge.text} ${currentBadge.border} flex items-center gap-1`}>
                {isFinalized && <Lock size={12} />}
                {currentBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 pl-4 tabular-nums">
              Inspection date: {session.reference_date}{session.regulatory_product_class && session.regulatory_product_class !== 'UNKNOWN' ? ` • ${productClass}` : ''}
            </p>
          </div>
        </div>

        {/* Action Area: Back to History, Finalize Button or Report Download Group */}
        <div className="flex flex-wrap items-center gap-2">
          {onBackToHistory && (
            <button
              onClick={onBackToHistory}
              className="flex min-h-11 items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
            >
              <ArrowLeft size={14} /> Back to History
            </button>
          )}
          {isFinalized ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  try {
                    await downloadReportPdf(session.inspection_id);
                  } catch (err) {
                    console.error('Failed to download PDF report', err);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                <Download size={14} /> Download PDF report
              </button>
              <button
                onClick={async () => {
                  try {
                    await downloadReportDocx(session.inspection_id);
                  } catch (err) {
                    console.error('Failed to download DOCX report', err);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <FileText size={14} /> Download Word report
              </button>
            </div>
          ) : canFinalize ? (
            <button
              data-finalize=""
              onClick={openFinalizeDialog}
              disabled={!readyToReviewReport}
              title={!packageInfoReviewed ? 'Confirm the detected package information first' : undefined}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckSquare size={18} /> Review and finalize report
            </button>
          ) : null}
        </div>
      </div>

      <InspectionProgress steps={steps} onJump={onJump} hasAnalysis={hasAnalysis} />
    </header>
  );
}
