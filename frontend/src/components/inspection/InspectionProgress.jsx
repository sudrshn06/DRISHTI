import { CheckCircle2, ChevronDown } from 'lucide-react';

export default function InspectionProgress({ steps, onJump, hasAnalysis }) {
  const targets = {
    photos: 'package-photo-section',
    confirm: hasAnalysis ? 'package-information-section' : null,
    assessment: 'assessment-section',
  };
  return (
    <ol aria-label="Inspection progress" className="inspection-steps">
      {steps.map((step, index) => {
        const target = targets[step.id];
        const content = (
          <>
            {step.done ? <CheckCircle2 size={16} aria-hidden /> : <span aria-hidden>{index + 1}</span>}
            <span>
              <span className="sr-only">{step.done ? 'Complete' : step.active ? 'Active' : 'Pending'} — </span>
              {step.label}
            </span>
            {target && <ChevronDown size={14} aria-hidden />}
          </>
        );
        return (
          <li key={step.id} data-state={step.done ? 'done' : step.active ? 'active' : 'pending'}>
            {target ? (
              <button type="button" aria-controls={target} onClick={() => onJump(target)}>
                {content}
              </button>
            ) : <span>{content}</span>}
          </li>
        );
      })}
    </ol>
  );
}
