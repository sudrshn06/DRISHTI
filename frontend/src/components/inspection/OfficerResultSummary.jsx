import { AlertTriangle, CheckCircle2, CircleMinus, XCircle } from 'lucide-react';

const RESULT_STYLES = {
  COMPLIANT: {
    label: 'Compliant',
    icon: CheckCircle2,
    panel: 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/25',
    iconClass: 'text-emerald-700 dark:text-emerald-300',
    iconSurface: 'bg-emerald-100/80 ring-emerald-200',
  },
  NON_COMPLIANT: {
    label: 'Non-compliant',
    icon: XCircle,
    panel: 'border-rose-200 bg-gradient-to-br from-white to-rose-50/75 dark:border-rose-800 dark:bg-rose-950/25',
    iconClass: 'text-rose-700 dark:text-rose-300',
    iconSurface: 'bg-rose-100/80 ring-rose-200',
  },
  NEEDS_REVIEW: {
    label: 'Needs Officer Review',
    icon: AlertTriangle,
    panel: 'border-amber-200 bg-gradient-to-br from-white to-amber-50/80 dark:border-amber-800 dark:bg-amber-950/25',
    iconClass: 'text-amber-700 dark:text-amber-300',
    iconSurface: 'bg-amber-100/80 ring-amber-200',
  },
  FINALIZED_REVIEW: {
    label: 'Finalized with documented review items',
    icon: CheckCircle2,
    panel: 'border-[#bfd3e2] bg-gradient-to-br from-white to-[#eef6f8] dark:border-indigo-800 dark:bg-indigo-950/25',
    iconClass: 'text-[#087f83] dark:text-indigo-300',
    iconSurface: 'bg-[#e8f6f5] ring-[#bfd3e2]',
  },
  NOT_APPLICABLE: {
    label: 'Not Applicable',
    icon: CircleMinus,
    panel: 'border-slate-200 bg-gradient-to-br from-white to-slate-50 dark:border-slate-700 dark:bg-slate-900/40',
    iconClass: 'text-slate-600 dark:text-slate-300',
    iconSurface: 'bg-slate-100 ring-slate-200',
  },
};

const getOfficerResult = (session) => {
  const statutory = [
    ...(session.rule_evaluations || []),
    ...(session.food_label_evaluations || []),
  ];
  const findings = [...statutory, ...(session.visual_rule_evaluations || [])];
  const disposition = session.overall_disposition;
  const finalized = session.lifecycle_status === 'FINALIZED';
  if (disposition === 'VIOLATIONS_FOUND' || findings.some(item => item.status === 'FAIL')) {
    return {
      key: 'NON_COMPLIANT',
      reason: 'One or more mandatory requirements were not met. Review the findings below.',
    };
  }

  const needsPhotos = session.capture_status !== 'COMPLETE_EVIDENCE_CAPTURE';
  const needsReview = needsPhotos || session.active_clarification || session.required_context?.length
    || disposition === 'INCOMPLETE_INSPECTION' || disposition === 'REVIEW_REQUIRED'
    || findings.some(item => !['PASS', 'OBSERVATION_CLEAR', 'NOT_APPLICABLE'].includes(item.status));

  if (!needsReview && findings.length && findings.every(item => item.status === 'NOT_APPLICABLE')) {
    return { key: 'NOT_APPLICABLE', reason: 'The assessed requirements do not apply to this package.' };
  }

  if (!needsReview && disposition === 'NO_VIOLATIONS_DETECTED_IN_EVALUATED_SCOPE'
    && statutory.some(item => item.status === 'PASS')) {
    return { key: 'COMPLIANT', reason: 'No violations were found in the applicable requirements assessed.' };
  }

  if (finalized) {
    return {
      key: 'FINALIZED_REVIEW',
      reason: 'Uncertainties remain on record. They are not confirmed non-compliance findings.',
    };
  }

  return {
    key: 'NEEDS_REVIEW',
    reason: needsPhotos
      ? 'Check the requested photographs. Unreadable information has not been treated as legally absent.'
      : 'Some declarations require officer verification.',
  };
};

const OfficerResultSummary = ({ session }) => {
  const result = getOfficerResult(session);
  const style = RESULT_STYLES[result.key];
  const Icon = style.icon;

  return (
    <section className={`portal-result-reveal rounded-2xl border p-5 shadow-[0_8px_24px_rgba(16,42,67,0.05)] sm:p-6 ${style.panel}`} aria-live="polite">
      <div className="flex items-start gap-4">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1 ${style.iconSurface}`}>
          <Icon className={`h-6 w-6 ${style.iconClass}`} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Inspection result</p>
          <h2 className={`mt-1.5 text-2xl font-extrabold tracking-tight ${style.iconClass}`}>{style.label}</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700 dark:text-slate-300">{result.reason}</p>
        </div>
      </div>
    </section>
  );
};

export default OfficerResultSummary;
