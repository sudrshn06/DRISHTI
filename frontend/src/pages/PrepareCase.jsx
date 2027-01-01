import React, { useState, useEffect, useMemo } from 'react';
import InspectionDialog from '../components/inspection/InspectionDialog';
import { ArrowLeft, Download, Share2, AlertCircle, CheckSquare, Shield, Info } from 'lucide-react';
import { downloadEvidencePackage, getInspection } from '../services/api';
import {
  buildRegulatoryEscalationSummary,
  formatEscalationDate,
  formatFindingLabel,
  getConfirmedFailFindings,
  getFindingPresentation,
  getProductIdentity,
  isRegulatoryEscalationAvailable,
} from '../services/regulatoryEscalation';

const translateEnum = (val) => {
  if (!val) return '—';
  const mapping = {
    GENERIC_RETAIL_PACKAGE: 'Generic Retail Package',
    FOOD: 'Food Product',
    COSMETIC: 'Cosmetic Product',
    DRUG: 'Drug / Medical Product',
    DRAFT: 'Draft Case',
    IN_PROGRESS: 'In Progress',
    READY_FOR_REVIEW: 'Awaiting Review',
    FINALIZED: 'Finalized',
    VIOLATIONS_FOUND: 'Possible Violations Found',
    REVIEW_REQUIRED: 'Needs Review',
    NO_VIOLATIONS_DETECTED_IN_EVALUATED_SCOPE: 'No Violations Detected',
    INCOMPLETE_INSPECTION: 'More Package Evidence Needed',
  };
  return mapping[val] || val.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

export const PrepareCase = ({ officerId, inspectionId, onBack, externalPortalUrl }) => {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [officerNotes, setOfficerNotes] = useState('');
  const [complaintDraft, setComplaintDraft] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState({});

  const [showPortalConfirmation, setShowPortalConfirmation] = useState(false);

  useEffect(() => {
    if (inspectionId) {
      getInspection(inspectionId)
        .then((data) => {
          setSession(data);
        })
        .catch(() => {
          setError('Could not load the complaint details. Check the connection and try again.');
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [inspectionId]);

  const allViolations = useMemo(() => getConfirmedFailFindings(session), [session]);
  const identity = useMemo(() => getProductIdentity(session), [session]);
  const portalConfigured = Boolean(externalPortalUrl);

  const draftStorageKey = officerId && inspectionId ? `drishti_complaint_draft_${officerId}_${inspectionId}` : null;

  useEffect(() => {
    if (!session || !draftStorageKey) return;
    // The read-only summary always comes from the authorized finalized record.
    setComplaintDraft(buildRegulatoryEscalationSummary(session));
    try {
      const saved = JSON.parse(localStorage.getItem(draftStorageKey));
      if (saved?.expiresAt > Date.now() && typeof saved.officerNotes === 'string') {
        setOfficerNotes(saved.officerNotes);
      } else if (saved) {
        localStorage.removeItem(draftStorageKey);
      }
    } catch {
      // A blocked storage area must not prevent opening a case.
    }
  }, [session, draftStorageKey]);

  const updateNotes = (notes) => {
    setOfficerNotes(notes);
    setSuccess(false);
    if (!draftStorageKey) return;
    try {
      if (!notes) localStorage.removeItem(draftStorageKey);
      else localStorage.setItem(draftStorageKey, JSON.stringify({
        officerNotes: notes, expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      }));
    } catch {
      setError('Notes could not be stored on this device.');
    }
  };

  const handleExportPackage = async () => {
    setIsExporting(true);
    setError('');
    setSuccess(false);
    try {
      await downloadEvidencePackage(session.inspection_id, {
        complaint_draft: complaintDraft,
        officer_notes: officerNotes
      });
      setSuccess(true);
    } catch {
      setError('Could not prepare the evidence package. Check the connection and try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenPortalRequest = () => {
    if (portalConfigured) setShowPortalConfirmation(true);
  };

  const handleConfirmedPortalHandoff = () => {
    if (!portalConfigured) return;
    window.open(externalPortalUrl, '_blank', 'noopener,noreferrer');
    setShowPortalConfirmation(false);
  };

  const toggleTechnical = (id) => {
    setShowTechnicalDetails(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  if (loading) {
    return (
      <main aria-busy="true" className="flex flex-col items-center justify-center py-20 space-y-4 text-xs font-semibold text-slate-500">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
        <span role="status">Loading case evidence...</span>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="max-w-xl mx-auto py-12 px-4 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-200">Error Loading Case</h1>
        <p className="text-sm text-slate-600">{error || 'Case inspection record could not be resolved.'}</p>
        <button onClick={onBack} className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-xs font-bold rounded-lg border border-slate-250 hover:bg-slate-200 transition-all cursor-pointer">
          Back
        </button>
      </main>
    );
  }

  if (!isRegulatoryEscalationAvailable(session)) {
    return (
      <main className="max-w-xl mx-auto py-12 px-4 text-center space-y-4">
        <Shield className="w-12 h-12 text-slate-500 mx-auto" />
        <h1 className="text-lg font-bold text-slate-800 dark:text-slate-200">Regulatory escalation unavailable</h1>
        <p className="text-sm text-slate-600">
          {session.lifecycle_status !== 'FINALIZED'
            ? 'Regulatory escalation is available only after finalization.'
            : 'This finalized inspection has no confirmed deterministic FAIL finding.'}
        </p>
        <button onClick={onBack} className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-xs font-bold rounded-lg border border-slate-250 hover:bg-slate-200 transition-all cursor-pointer">
          Back
        </button>
      </main>
    );
  }

  return (
    <main className="portal-page case-review">
      <header>
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-teal-800">
          <ArrowLeft size={16} aria-hidden /> Back to Inspection
        </button>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-bold">Regulatory Escalation</h1>
          <span className="status-badge status-neutral"><Shield size={15} aria-hidden /> Finalized inspection</span>
        </div>
        <section aria-label="Inspection details" className="case-identity portal-card">
          <div>
            <p className="field-label">{identity.brand || 'Brand not recorded'}</p>
            <h2 className="text-lg font-bold">{identity.product}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {[session.product_category, session.regulatory_product_class]
                .filter(Boolean).map(translateEnum).join(' · ') || 'Package type not recorded'}
            </p>
          </div>
          <dl className="case-dates">
            <div><dt>Reference date</dt><dd>{session.reference_date}</dd></div>
            <div><dt>Finalization date</dt><dd>{formatEscalationDate(session)}</dd></div>
            <div className="col-span-full"><dt>Inspection reference</dt><dd>{session.inspection_id}</dd></div>
          </dl>
        </section>
      </header>

      <div className="case-columns">
        <section aria-labelledby="case-findings" className="portal-card">
          <div className="case-section-heading">
            <h2 id="case-findings">Confirmed non-compliance</h2>
            <span className="status-badge status-violation">{allViolations.length} {allViolations.length === 1 ? 'finding' : 'findings'}</span>
          </div>
          {allViolations.map((violation, vIdx) => {
            const isTechOpen = Boolean(showTechnicalDetails[`v-${vIdx}`]);
            const presentation = getFindingPresentation(session, violation);
            return (
              <article key={vIdx} className="case-finding">
                <div className="flex items-start gap-3">
                  <span className="case-number">{vIdx + 1}</span>
                  <div className="min-w-0">
                    <h3 className="font-bold">{presentation.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">{presentation.legalReference || 'Legal reference not recorded'}</p>
                  </div>
                </div>
                <p className="my-3 text-sm leading-6">{presentation.reason}</p>
                <dl className="case-evidence">
                  <div><dt>Observed evidence</dt><dd>{presentation.observedValue}</dd></div>
                  <div><dt>Source view</dt><dd>{presentation.sourceViews.length ? presentation.sourceViews.map(formatFindingLabel).join(', ') : 'Not linked'}</dd></div>
                  <div><dt>Evidence references</dt><dd>{presentation.evidenceIds.length ? presentation.evidenceIds.join(', ') : 'None recorded'}</dd></div>
                </dl>
                <button type="button" aria-expanded={isTechOpen} aria-controls={`case-details-${vIdx}`}
                  onClick={() => toggleTechnical(`v-${vIdx}`)}
                  className="mt-1 flex items-center gap-2 text-sm font-semibold text-teal-800">
                  <Info size={15} aria-hidden />
                  {isTechOpen ? 'Hide details' : 'View details'}
                  <span className="sr-only"> for finding {vIdx + 1}</span>
                </button>
                <dl id={`case-details-${vIdx}`} hidden={!isTechOpen} className="case-evidence">
                  <div><dt>Rule code</dt><dd>{violation.rule_id}</dd></div>
                  <div><dt>Status code</dt><dd>{violation.status}</dd></div>
                  <div><dt>Domain</dt><dd>{formatFindingLabel(violation.domain)}</dd></div>
                </dl>
              </article>
            );
          })}
        </section>

        <div className="grid min-w-0 gap-4">
          <section className="portal-card" aria-labelledby="case-preparation">
            <div className="case-section-heading"><h2 id="case-preparation">Complaint preparation</h2></div>
            <div className="case-body">
              <label htmlFor="complaint-summary" className="field-label">Complaint summary (read-only)</label>
              <p id="summary-help" className="case-hint">Generated from confirmed failures in the finalized inspection.</p>
              <textarea id="complaint-summary" aria-describedby="summary-help" value={complaintDraft} readOnly rows={8} />
              <label htmlFor="officer-notes" className="field-label mt-4">Officer notes (optional)</label>
              <p id="notes-help" className="case-hint">These notes accompany the evidence package. They do not change the findings.</p>
              <textarea id="officer-notes" aria-describedby="notes-help" value={officerNotes}
                onChange={(e) => updateNotes(e.target.value)}
                placeholder="Add observations about the package or inspection conditions" rows={3} />
              <button type="button" onClick={handleExportPackage} disabled={isExporting || allViolations.length === 0}
                aria-busy={isExporting} className="case-action case-download mt-4">
                <Download size={18} aria-hidden />
                {isExporting ? 'Preparing evidence package...' : 'Download Evidence Package'}
              </button>
              {error && <p role="alert" className="mt-3 flex gap-2 text-sm text-red-800">
                <AlertCircle size={18} className="shrink-0" aria-hidden />{error}
              </p>}
              {success && <p role="status" className="mt-3 flex gap-2 text-sm text-emerald-800">
                <CheckSquare size={18} className="shrink-0" aria-hidden />Evidence package prepared. Check the downloaded ZIP before continuing.
              </p>}
            </div>
          </section>
          <section className="portal-card case-body" aria-labelledby="case-handoff">
            <h2 id="case-handoff" className="font-bold">External complaint portal</h2>
            <p id="handoff-notice" className="mt-2 text-sm leading-6">
              <strong>DRISHTI has not submitted a complaint.</strong> If you choose to proceed, complete the form and upload evidence yourself on the official portal.
            </p>
            <button type="button" onClick={handleOpenPortalRequest} disabled={!portalConfigured}
              aria-haspopup="dialog" aria-describedby={portalConfigured ? 'handoff-notice' : 'portal-unavailable'}
              className="case-action case-portal mt-3">
              <Share2 size={17} aria-hidden /> Open Official Complaint Portal
            </button>
            {!portalConfigured && <p id="portal-unavailable" className="mt-2 text-sm text-amber-900">External complaint portal is not configured.</p>}
          </section>
        </div>
      </div>

      {showPortalConfirmation && (
        <InspectionDialog titleId="submission-confirm-title" onClose={() => setShowPortalConfirmation(false)}>
          <div className="space-y-4 p-5 sm:p-6">
            <div>
              <h2 id="submission-confirm-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">Officer confirmation required</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                This will open the configured official portal. DRISHTI will not submit the complaint. Review all information again before completing submission on the portal.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowPortalConfirmation(false)}
                className="min-h-12 rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
              >
                Go back
              </button>
              <button
                type="button"
                onClick={handleConfirmedPortalHandoff}
                className="min-h-12 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Confirm and open portal
              </button>
            </div>
          </div>
        </InspectionDialog>
      )}
    </main>
  );
};

export default PrepareCase;
