import { CheckCircle2 } from 'lucide-react';

export default function InspectionProgress({ steps }) {
  return (
    <ol aria-label="Inspection progress" className="grid grid-cols-2 gap-2 border-t pt-4 text-xs sm:grid-cols-3 xl:grid-cols-6">
      {steps.map(step => (
        <li key={step.id} className={`flex items-center gap-2 rounded-lg border p-2 ${
          step.done ? 'border-emerald-200 text-emerald-800 dark:text-emerald-300'
          : step.active ? 'border-indigo-500 font-bold text-indigo-800 dark:text-indigo-200'
          : 'border-slate-200 text-slate-600 dark:text-slate-300'
        }`}>
          {step.done ? <CheckCircle2 aria-hidden size={16} className="shrink-0" />
            : <span aria-hidden className={`h-3 w-3 shrink-0 rounded-full border ${step.active ? 'bg-indigo-600' : ''}`} />}
          <span><span className="sr-only">{step.done ? 'Complete' : step.active ? 'Active' : 'Pending'} — </span>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
