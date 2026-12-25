import { useState, useEffect, useRef } from 'react';
import { captureCoverage } from '../services/captureCoverage';
import FinalizationDialog from '../components/inspection/FinalizationDialog';
import CaptureChecklist from '../components/inspection/CaptureChecklist';
import InspectionContextEditor from '../components/inspection/InspectionContextEditor';
import InspectionHeader from '../components/inspection/InspectionHeader';
import { foodQuestions } from '../services/foodContext';
import {
  Camera, CheckCircle2, AlertCircle, RefreshCw, Layers,
  ChevronDown, ChevronRight, HelpCircle, Lock, FileText, Download,
  CheckSquare, ArrowLeft, WifiOff, History
} from 'lucide-react';
import {
  startInspection, uploadCapture, getActivePlan, updateInspectionContext,
  finalizeInspection, downloadReportPdf, downloadReportDocx, getInspection,
  getCaptureImage, confirmPackageInformation, correctDeclaration,
  getRelatedInspections
} from '../services/api';
import {
  listPendingCaptures,
  removePendingCapture,
  savePendingCapture,
} from '../services/pendingCaptureStore';
import { isRegulatoryEscalationAvailable } from '../services/regulatoryEscalation';
import EvidenceImageViewer from '../components/ocr/EvidenceImageViewer';
import EvidenceInspectorPanel, { PackagePresentationChecks } from '../components/ocr/EvidenceInspectorPanel';
import DetectedPackageContextCard from '../components/inspection/DetectedPackageContextCard';
import FindingReview from '../components/inspection/FindingReview';
import OfficerResultSummary from '../components/inspection/OfficerResultSummary';
import PackageInformationCard from '../components/inspection/PackageInformationCard';
import DeclarationCorrectionModal from '../components/inspection/DeclarationCorrectionModal';

const LIFECYCLE_BADGES = {
  DRAFT: { label: 'New inspection', bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-300 dark:border-slate-700' },
  IN_PROGRESS: { label: 'Inspection in progress', bg: 'bg-indigo-50 dark:bg-indigo-950/40', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-800' },
  READY_FOR_REVIEW: { label: 'Ready for review', bg: 'bg-amber-50 dark:bg-amber-950/40', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800' },
  FINALIZED: { label: 'Inspection finalized', bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800' }
};
const translateEnum = (val) => {
  if (!val) return '—';
  const mapping = {
    GENERIC_RETAIL_PACKAGE: 'Standard Retail Package',
    FOOD: 'Food Product (FSSAI Regime)',
    NON_FOOD: 'Non-Food Retail Product',
    COSMETIC: 'Cosmetic Product',
    DRUG: 'Drug / Medical Product',
    CERTIFIED_SEED: 'Certified Agricultural Seed',
    DRAFT: 'New Inspection',
    IN_PROGRESS: 'In Progress',
    READY_FOR_REVIEW: 'Ready for Review',
    FINALIZED: 'Finalized',
    VIOLATIONS_FOUND: 'Violations Detected',
    REVIEW_REQUIRED: 'Review Required',
    NO_VIOLATIONS_DETECTED_IN_EVALUATED_SCOPE: 'No Violations Detected',
    INCOMPLETE_INSPECTION: 'Incomplete Evidence',
    SUFFICIENT_FOR_ABSENCE_EVALUATION: 'Complete Evidence Captured',
    INSUFFICIENT_FOR_ABSENCE_EVALUATION: 'Incomplete Evidence (Absence Checks Deferred)',
    COMPLETE_EVIDENCE_CAPTURE: 'Complete Evidence Set',
    INCOMPLETE_EVIDENCE_CAPTURE: 'Incomplete Evidence Set',
    DOMESTIC: 'Domestic (Manufactured in India)',
    IMPORTED: 'Imported Commodity',
    ELECTRONIC: 'Electronic Product',
    NON_ELECTRONIC: 'Non-Electronic Product',
    UNKNOWN: 'Unspecified / Unknown',
    OBSERVATION_CLEAR: 'Observation Clear',
    PASS: 'Complies',
    FAIL: 'Possible Violation',
    NOT_APPLICABLE: 'Not Applicable',
    plan_software_1: 'Standard Retail Inspection Plan'
  };
  return mapping[val] || val.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

const getOfficerError = (err, fallback) => {
  const code = err?.response?.data?.error?.code;
  if (code === 'OCR_BUSY' || code === 'UPLOAD_BUSY') return 'Photograph processing is busy. Wait a few seconds, then retry.';
  if (code === 'RATE_LIMIT_EXCEEDED') return 'Request limit reached. Wait one minute before retrying.';
  if (code === 'OCR_WORKLOAD_EXCEEDED') return 'Too much text in one photograph. Capture the label in separate panels.';
  if (code === 'IMAGE_TOO_LARGE' || code === 'IMAGE_DIMENSIONS_TOO_LARGE') return 'Photograph exceeds the size limit. Choose a smaller original or retake at a lower resolution.';
  if (code === 'INVALID_FILE_TYPE' || code === 'INVALID_IMAGE') return 'Choose a valid JPEG or PNG photograph.';
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string' && !/schema|json|ocr|gemini|database|sql|api/i.test(detail)) {
    return detail;
  }
  return fallback;
};

const MultiViewInspection = ({
  initialInspectionId = null,
  onBackToHistory = null,
  onPrepareCase = null,
  onInspectionStarted = null,
  onOpenInspection = null,
}) => {
  const [activePlan, setActivePlan] = useState(null);
  const [session, setSession] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [contextUpdating, setContextUpdating] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [reportApproved, setReportApproved] = useState(false);
  const [reviewSaving, setReviewSaving] = useState(false);
  const [correctionItem, setCorrectionItem] = useState(null);
  const [correctionSaving, setCorrectionSaving] = useState(false);
  const [correctionError, setCorrectionError] = useState('');
  const [pendingUploads, setPendingUploads] = useState({});
  const [pendingStorageWarning, setPendingStorageWarning] = useState('');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [guidance, setGuidance] = useState('');
  const [relatedInspections, setRelatedInspections] = useState([]);
  
  // Visual Evidence Traceability State
  const [imageUrls, setImageUrls] = useState({});
  const [imageLoadStates, setImageLoadStates] = useState({});
  const imageUrlsRef = useRef({});
  const [activeViewId, setActiveViewId] = useState('FRONT');
  const [sourceId, setSourceId] = useState(null);
  const [selectedEvidenceIds, setSelectedEvidenceIds] = useState([]);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [selectedFieldName, setSelectedFieldName] = useState(null);
  
  const [formData, setFormData] = useState({
    reference_date: new Date().toISOString().split('T')[0],
    product_category: 'GENERIC_RETAIL_PACKAGE',
    capture_plan_id: 'plan_software_1',
    product_origin: 'UNKNOWN',
    regulatory_product_class: 'UNKNOWN',
    date_regulatory_regime: 'UNKNOWN',
    date_package_exemption: 'UNKNOWN',
    is_electronic: 'UNKNOWN',
    package_structure: 'UNKNOWN',
    alcohol_context: 'UNKNOWN'
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [uploadingView, setUploadingView] = useState(null);
  const hasUnsafePendingCapture = Object.values(pendingUploads).some(
    (item) => item.persisted === false,
  );

  const rememberImageUrl = (captureId, viewId, blob) => {
    const objectUrl = URL.createObjectURL(blob);
    setImageUrls((current) => {
      const previous = current[captureId];
      if (previous && previous !== objectUrl && previous.startsWith('blob:')) {
        URL.revokeObjectURL(previous);
      }
      const next = { ...current, [captureId]: objectUrl };
      if (viewId) next[viewId] = objectUrl;
      imageUrlsRef.current = next;
      return next;
    });
    return objectUrl;
  };

  const loadStoredCaptureImage = async (inspectionId, capture) => {
    setImageLoadStates((current) => ({ ...current, [capture.capture_id]: 'loading' }));
    try {
      const blob = await getCaptureImage(inspectionId, capture.capture_id);
      rememberImageUrl(capture.capture_id, capture.view_id, blob);
      setImageLoadStates((current) => ({ ...current, [capture.capture_id]: 'loaded' }));
    } catch {
      setImageLoadStates((current) => ({ ...current, [capture.capture_id]: 'unavailable' }));
    }
  };

  const restorePendingUploads = async (inspectionId) => {
    try {
      const records = await listPendingCaptures(inspectionId);
      const restored = {};
      const restoredImageUrls = {};
      records.forEach((record) => {
        const localUrl = URL.createObjectURL(record.file);
        restored[record.viewId] = { file: record.file, localUrl, persisted: true };
        restoredImageUrls[record.viewId] = localUrl;
      });
      setPendingUploads(restored);
      setImageUrls((current) => {
        const next = { ...current, ...restoredImageUrls };
        imageUrlsRef.current = next;
        return next;
      });
      if (records.length > 0) {
        setError(`${records.length} photograph${records.length === 1 ? '' : 's'} waiting to upload. Reconnect and retry.`);
      }
    } catch {
      setPendingStorageWarning('This device cannot preserve waiting photographs after the app closes. Keep this screen open or retake them later.');
    }
  };

  const queuePendingUpload = async (inspectionId, viewId, file, localUrl) => {
    const alreadyPersisted = pendingUploads[viewId]?.persisted === true;
    setPendingUploads((current) => ({
      ...current,
      [viewId]: { file, localUrl, persisted: alreadyPersisted },
    }));
    if (alreadyPersisted) return true;

    try {
      await savePendingCapture(inspectionId, viewId, file);
      setPendingUploads((current) => ({
        ...current,
        [viewId]: { file, localUrl, persisted: true },
      }));
      setPendingStorageWarning('');
      return true;
    } catch {
      setPendingStorageWarning('This waiting photograph will be lost if the app or browser is closed. Keep this screen open or retake it later.');
      return false;
    }
  };

  useEffect(() => {
    // Fetch the active prototype plan on mount
    getActivePlan().then(setActivePlan).catch(console.error);
  }, []);

  useEffect(() => () => {
    new Set(Object.values(imageUrlsRef.current)).forEach((url) => {
      if (url?.startsWith?.('blob:')) URL.revokeObjectURL(url);
    });
  }, []);

  useEffect(() => {
    if (!hasUnsafePendingCapture) return undefined;
    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [hasUnsafePendingCapture]);

  useEffect(() => {
    const markOnline = () => setIsOnline(true);
    const markOffline = () => setIsOnline(false);
    window.addEventListener('online', markOnline);
    window.addEventListener('offline', markOffline);
    return () => {
      window.removeEventListener('online', markOnline);
      window.removeEventListener('offline', markOffline);
    };
  }, []);

  useEffect(() => {
    if (initialInspectionId) {
      setLoading(true);
      setError('');
      getInspection(initialInspectionId)
        .then((data) => {
          setSession(data);
          setLastSavedAt(new Date());
          data.captures?.forEach((capture) => loadStoredCaptureImage(data.inspection_id, capture));
          restorePendingUploads(data.inspection_id);
        })
        .catch((err) => {
          setError(getOfficerError(err, 'Could not load this inspection. Check the connection and try again.'));
        })
        .finally(() => {
          setLoading(false);
        });
    } else {
      setSession(null);
      setPendingUploads({});
    }
  }, [initialInspectionId]);

  useEffect(() => {
    if (!session?.inspection_id || session.captures?.length === 0) {
      setRelatedInspections([]);
      return;
    }
    let active = true;
    getRelatedInspections(session.inspection_id)
      .then((items) => {
        if (active) setRelatedInspections(items || []);
      })
      .catch(() => {
        if (active) setRelatedInspections([]);
      });
    return () => { active = false; };
  }, [
    session?.inspection_id,
    session?.captures?.length,
    session?.package_information_review?.basis_fingerprint,
  ]);

  const handleStart = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await startInspection(formData);
      setSession(result);
      setLastSavedAt(new Date());
      onInspectionStarted?.(result.inspection_id);
    } catch (err) {
      setError(getOfficerError(err, 'Could not start the inspection. Check the connection and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (viewId, file) => {
    if (!file) return;
    if (session?.lifecycle_status === 'FINALIZED') {
      setError('This inspection has been finalized and its photographs are locked.');
      return;
    }
    const localUrl = rememberImageUrl(`pending-${viewId}`, viewId, file);
    setGuidance('');
    const persisted = await queuePendingUpload(
      session.inspection_id,
      viewId,
      file,
      localUrl,
    );

    if (!navigator.onLine) {
      setError(persisted
        ? 'No connection. The photograph is waiting safely on this device. Reconnect and tap “Retry photograph.”'
        : 'No connection. Keep this screen open and tap “Retry photograph” after reconnecting.');
      return;
    }

    setUploadingView(viewId);
    setError('');
    try {
      const result = await uploadCapture(session.inspection_id, viewId, file, session.revision);
      
      const previousIds = new Set(session.captures.map(c => c.capture_id));
      const newCapture = result.captures?.find(c => c.view_id === viewId && !previousIds.has(c.capture_id));
      if (newCapture) {
        setImageUrls((current) => {
          const next = { ...current, [viewId]: localUrl, [newCapture.capture_id]: localUrl };
          imageUrlsRef.current = next;
          return next;
        });
        setImageLoadStates((current) => ({ ...current, [newCapture.capture_id]: 'loaded' }));
      }
      
      handleSelectEvidence([], newCapture?.capture_id, viewId);
      setSession(result);
      setPendingUploads((current) => {
        const next = { ...current };
        delete next[viewId];
        return next;
      });
      try {
        await removePendingCapture(session.inspection_id, viewId);
      } catch {
        setPendingStorageWarning('The photograph is saved to the inspection, but its temporary device copy could not be cleared.');
      }
      setLastSavedAt(new Date());
    } catch (err) {
      setError(getOfficerError(
        err,
        persisted
          ? 'The photograph is waiting safely on this device. Check the connection and tap “Retry photograph.”'
          : 'The photograph could not be saved. Keep this screen open and retry.',
      ));
    } finally {
      setUploadingView(null);
    }
  };

  const handleRetryUpload = (viewId) => {
    const pending = pendingUploads[viewId];
    if (pending) handleUpload(viewId, pending.file);
  };

  const handleFileSelection = (viewId, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) handleUpload(viewId, file);
  };

  const [reviewOrigin, setReviewOrigin] = useState(null);
  const handleSelectEvidence = (evidenceIds, captureId, viewId, finding = null, fieldName = null) => {
    setReviewOrigin(null);
    setSourceId(captureId || null);
    setSelectedEvidenceIds(evidenceIds || []);
    setSelectedFinding(finding);
    setSelectedFieldName(fieldName);
    if (viewId) {
      setActiveViewId(viewId);
    }
  };

  const handleUpdateContext = async (updates) => {
    if (session?.lifecycle_status === 'FINALIZED') {
      setError('This inspection has been finalized and its confirmed details are locked.');
      return;
    }
    setContextUpdating(true);
    setError('');
    try {
      const result = await updateInspectionContext(session.inspection_id, updates, session.revision);
      setSession(result);
      setLastSavedAt(new Date());
    } catch (err) {
      setError(getOfficerError(err, 'Could not save the confirmed details. Check the connection and try again.'));
    } finally {
      setContextUpdating(false);
    }
  };

  const handleFinalize = async () => {
    setFinalizing(true);
    setError('');
    try {
      const result = await finalizeInspection(session.inspection_id, session.revision);
      setSession(result);
      setShowFinalizeModal(false);
      setReportApproved(false);
      setGuidance('');
      setLastSavedAt(new Date());
    } catch (err) {
      setError(getOfficerError(err, 'Could not finalize the report. Review the inspection and try again.'));
    } finally {
      setFinalizing(false);
    }
  };

  const handleConfirmPackageInformation = async () => {
    setReviewSaving(true);
    setError('');
    try {
      const result = await confirmPackageInformation(session.inspection_id, session.revision);
      setSession(result);
      setLastSavedAt(new Date());
    } catch (err) {
      setError(getOfficerError(err, 'Could not save your confirmation. Check the connection and try again.'));
    } finally {
      setReviewSaving(false);
    }
  };

  const handleCorrectCandidate = (candidate, index) => {
    const captureId = candidate.capture_ids?.[0];
    const capture = session.captures?.find((item) => item.capture_id === captureId);
    const viewId = capture?.view_id || activeViewId;
    handleSelectEvidence(candidate.evidence_ids, captureId, viewId, null, candidate.field);
    setCorrectionError('');
    const producingOverride = [...(session.officer_declaration_overrides || [])]
      .reverse()
      .find((override) => (
        override.field === candidate.field
        && override.confirmed_candidate?.raw_value === candidate.raw_value
      ));
    setCorrectionItem({
      candidate,
      originalCandidate: producingOverride?.observed_candidate || candidate,
      index,
    });
  };

  const handleSubmitCorrection = async (correction) => {
    setCorrectionSaving(true);
    setCorrectionError('');
    try {
      const result = await correctDeclaration(session.inspection_id, correction, session.revision);
      setSession(result);
      setReportApproved(false);
      setCorrectionItem(null);
      setLastSavedAt(new Date());
      setGuidance('Correction saved. Please review the updated package information and assessment.');
    } catch (err) {
      setCorrectionError(getOfficerError(err, 'Could not save this correction. Check the visible value and try again.'));
    } finally {
      setCorrectionSaving(false);
    }
  };

  if (!session) {
    return (
      <div className="max-w-2xl mx-auto py-8 px-4 space-y-4">
        {onBackToHistory && (
          <button
            onClick={onBackToHistory}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <ArrowLeft size={16} />
            Back to History
          </button>
        )}
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-6">
          <div className="flex items-center gap-3 mb-6 border-b border-slate-100 dark:border-slate-700 pb-4">
            <div className="p-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <Layers size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Start inspection</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Enter the inspection date, then photograph the package sides requested on the next screen.
              </p>
            </div>
          </div>
          
          {error && (
            <div className="mb-6 p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-lg flex items-start gap-3 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p role="alert">{error}</p>
            </div>
          )}

          <form onSubmit={handleStart} className="space-y-4">
            <div>
              <label htmlFor="reference-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Reference Date</label>
              <input
                id="reference-date"
                type="date"
                required
                value={formData.reference_date}
                onChange={(e) => setFormData({...formData, reference_date: e.target.value})}
                className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 dark:text-slate-200"
              />
            </div>
            <details className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">View inspection setup</summary>
              <p className="mt-2 text-xs text-slate-500">Standard packaged commodity inspection • Requested views are selected automatically.</p>
            </details>
            
            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 text-base font-bold text-white transition-colors hover:bg-indigo-700"
            >
              {loading ? <RefreshCw className="animate-spin w-5 h-5" /> : 'Start Inspection'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- Session Active State ---
  const requiredViews = activePlan?.views.filter(v => v.required) || [];
  const capturedRequiredViews = session.captures.filter(c => 
    requiredViews.some(rv => rv.view_id === c.view_id)
  );
  const uniqueCapturedRequired = new Set(capturedRequiredViews.map(c => c.view_id)).size;
  const coverageWarnings = captureCoverage(activePlan?.views ?? [], session.captures);

  const isFinalized = session.lifecycle_status === 'FINALIZED';
  const hasCaptures = session.captures && session.captures.length > 0;
  const hasAnalysis = session.rule_evaluations && session.rule_evaluations.length > 0;
  const canFinalize = !isFinalized && hasCaptures && hasAnalysis;
  const packageInfoReviewed = Boolean(session.package_information_review);
  const pendingUploadCount = Object.keys(pendingUploads).length;
  const allPendingPersisted = pendingUploadCount > 0
    && Object.values(pendingUploads).every((item) => item.persisted);
  const detectedContextDismissed = session.dismissed_clarifications?.includes('DETECTED_PACKAGE_CONTEXT');
  const needsDetectedContextConfirmation = Boolean(
    !isFinalized
    && !detectedContextDismissed
    && session.detected_package_context?.ready_for_confirmation
    && session.detected_package_context.suggestions?.some(
      (item) => !session[item.field] || session[item.field] === 'UNKNOWN',
    )
  );

  const currentBadge = LIFECYCLE_BADGES[session.lifecycle_status] || LIFECYCLE_BADGES.IN_PROGRESS;
  const regulatoryEscalationAvailable = isRegulatoryEscalationAvailable(session);
  const readyToReviewReport = canFinalize && packageInfoReviewed && !needsDetectedContextConfirmation;

  // Process Progress Steps
  const steps = [
    { id: 'start', label: 'Started', done: true, active: false },
    { id: 'photos', label: 'Photographs', done: session.capture_status === 'COMPLETE_EVIDENCE_CAPTURE', active: session.capture_status !== 'COMPLETE_EVIDENCE_CAPTURE' },
    { id: 'confirm', label: 'Confirm details', done: packageInfoReviewed && !needsDetectedContextConfirmation, active: hasCaptures && (!packageInfoReviewed || needsDetectedContextConfirmation) },
    { id: 'assessment', label: 'Assessment', done: hasAnalysis, active: hasCaptures && !hasAnalysis },
    { id: 'report', label: 'Report', done: isFinalized, active: readyToReviewReport },
    { id: 'escalation', label: 'Escalation', done: isFinalized && !regulatoryEscalationAvailable, active: regulatoryEscalationAvailable },
  ];

  // Statutory Findings Counts
  const statutoryFindings = [
    ...(session.rule_evaluations || []),
    ...(session.food_label_evaluations || []),
  ];
  const passCount = statutoryFindings.filter(r => r.status === 'PASS').length;
  const failCount = statutoryFindings.filter(r => r.status === 'FAIL').length;
  const reviewCount = statutoryFindings.filter(r => r.status === 'REVIEW_REQUIRED').length;
  const notApplicableCount = statutoryFindings.filter(r => r.status === 'NOT_APPLICABLE').length;
  const visualReviewCount = (session.visual_rule_evaluations || []).filter((result) => (
    result.status === 'REVIEW_REQUIRED'
    || result.status === 'NEEDS_RECAPTURE'
    || result.status === 'NOT_EVALUABLE'
  )).length;
  const advisoryReviewCount = reviewCount + visualReviewCount;
  const firstPendingViewId = Object.keys(pendingUploads)[0] || null;
  const scrollToWorkflowSection = (sectionId) => {
    const section = document.getElementById(sectionId);
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: 'start' });
  };
  const locateEvidence = (ids, captureId, viewId, field, origin) => {
    handleSelectEvidence(ids, captureId, viewId, null, field);
    setReviewOrigin(origin);
    scrollToWorkflowSection('source-photograph');
  };
  const returnToReview = () => {
    if (reviewOrigin?.isConnected) {
      reviewOrigin.focus({ preventScroll: true });
      reviewOrigin.scrollIntoView({ block: 'center' });
    } else {
      scrollToWorkflowSection('assessment-section');
    }
    setReviewOrigin(null);
  };
  const openFinalizeDialog = () => {
    setError('');
    setReportApproved(false);
    setShowFinalizeModal(true);
  };
  return (
    <main className="portal-page space-y-6 py-6 pb-40 lg:pb-8">
      
      <InspectionHeader
        currentBadge={currentBadge} isFinalized={isFinalized} session={session}
        productClass={translateEnum(session.regulatory_product_class)}
        onBackToHistory={onBackToHistory} canFinalize={canFinalize}
        readyToReviewReport={readyToReviewReport} packageInfoReviewed={packageInfoReviewed}
        openFinalizeDialog={openFinalizeDialog} steps={steps}
        onJump={scrollToWorkflowSection} hasAnalysis={hasAnalysis}
      />

      {/* Finalized Actions Panel */}
      {isFinalized && (
        <div className="bg-white dark:bg-slate-800 border border-slate-200/85 dark:border-slate-700/85 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-105 dark:border-slate-700 pb-3">
            <Lock size={16} className="text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Finalized inspection
            </h3>
          </div>

          <div className={`grid grid-cols-1 gap-4 ${regulatoryEscalationAvailable ? 'md:grid-cols-2' : 'md:max-w-2xl'}`}>
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/20">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Inspection report
                </h4>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Download the report approved and finalized by the officer.
                </p>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  onClick={async () => {
                    try { await downloadReportPdf(session.inspection_id); } catch (err) { console.error(err); }
                  }}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  <Download size={18} /> Download PDF
                </button>
                <button
                  onClick={async () => {
                    try { await downloadReportDocx(session.inspection_id); } catch (err) { console.error(err); }
                  }}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  <FileText size={18} /> Download Word
                </button>
              </div>
            </div>

            {regulatoryEscalationAvailable && (
              <div className="flex flex-col justify-between rounded-xl border border-red-200 bg-red-50/40 p-4 dark:border-red-800 dark:bg-red-950/15">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Regulatory escalation</h4>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    Review the existing confirmed FAIL findings and evidence before deciding whether to proceed to an official portal. Nothing is submitted automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onPrepareCase && onPrepareCase(session.inspection_id)}
                  className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-red-800"
                >
                  <FileText size={18} /> Report Non-Compliance
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {relatedInspections.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-labelledby="previous-inspections-title">
          <div className="flex items-start gap-3">
            <History className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 id="previous-inspections-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Previous inspections — reference only</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                These records share strong stored identifiers with the current inspection. Their outcomes, corrections, notes and findings are never copied into this inspection.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {relatedInspections.map((item) => (
              <article key={item.inspection_id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/30">
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {[item.brand, item.product_name].filter(Boolean).join(' — ') || 'Matched package record'}
                </p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">Inspection date: {item.reference_date}</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">Historical status: {translateEnum(item.overall_disposition || item.lifecycle_status)}</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">Matched by: {item.match_basis.map(translateEnum).join(', ')}</p>
                {onOpenInspection && (
                  <button
                    type="button"
                    onClick={() => onOpenInspection(item.inspection_id)}
                    className="mt-3 min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  >
                    View historical record
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {!isOnline && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/25 dark:text-amber-300" role="status">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">No connection</p>
            <p className="mt-1">The saved inspection remains available. Waiting photographs can be uploaded after reconnecting.</p>
          </div>
        </div>
      )}

      {pendingUploadCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/25 dark:text-amber-300" role="status">
          <p className="font-bold">{pendingUploadCount} photograph{pendingUploadCount === 1 ? '' : 's'} waiting to upload</p>
          <p className="mt-1">
            {allPendingPersisted
              ? 'Kept on this device until the inspection service confirms they are saved.'
              : 'Keep this screen open. At least one waiting photograph could not be preserved after closing.'}
          </p>
        </div>
      )}

      {pendingStorageWarning && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/25 dark:text-rose-300" role="alert">
          {pendingStorageWarning}
        </div>
      )}

      {lastSavedAt && isOnline && !isFinalized && (
        <p className="text-right text-xs font-medium text-slate-500 dark:text-slate-400" role="status">
          Inspection saved • {lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      )}

      {guidance && !isFinalized && (
        <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/25 dark:text-indigo-300">
          <Camera className="mt-0.5 h-5 w-5 shrink-0" />
          <p>{guidance}</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 rounded-xl border border-rose-200 dark:border-rose-800 flex items-start gap-3 text-xs">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p role="alert">{error}</p>
        </div>
      )}

      {/* Main Two-Column Workflow Workspace */}
      <div id="package-photo-section" tabIndex={-1} className="inspection-workspace-grid">
        
        {/* Desktop left column: package photographs, legal assessment and officer context */}
        <div className="inspection-workspace-column">
          <div className="workspace-photographs space-y-6">
          {/* Interactive Evidence Image Viewer with Responsive SVG Overlay */}
          <EvidenceImageViewer
            views={activePlan?.views || []}
            captures={session.captures || []}
            activeViewId={activeViewId}
            sourceId={sourceId}
            onReturn={reviewOrigin ? returnToReview : null}
            onSelectView={(id) => handleSelectEvidence([], null, id)}
            selectedEvidenceIds={selectedEvidenceIds}
            selectedFinding={selectedFinding}
            selectedFieldName={selectedFieldName}
            imageUrls={imageUrls}
            imageLoadStates={imageLoadStates}
            onRetryImage={(capture) => loadStoredCaptureImage(session.inspection_id, capture)}
            onUploadCapture={isFinalized ? null : handleUpload}
            isUploading={uploadingView !== null}
            onSelectEvidence={handleSelectEvidence}
          />

            <CaptureChecklist
              views={activePlan?.views || []} session={session} requiredViews={requiredViews}
              uniqueCapturedRequired={uniqueCapturedRequired} coverageWarnings={coverageWarnings}
              activeViewId={activeViewId} isFinalized={isFinalized} pendingUploads={pendingUploads}
              uploadingView={uploadingView} isOnline={isOnline}
              handleRetryUpload={handleRetryUpload} handleFileSelection={handleFileSelection}
              openView={(id) => {
                handleSelectEvidence([], null, id);
                scrollToWorkflowSection('source-photograph');
              }}
            />
          </div>
          <div id="assessment-section" tabIndex={-1} className="workspace-assessment space-y-6">
            {hasAnalysis && <OfficerResultSummary session={session} />}

            <FindingReview findings={statutoryFindings} captures={session.captures || []}
              views={activePlan?.views} onLocate={locateEvidence} />

            {/* Inspection Analysis Header & Clarification Box */}
            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
                    <Layers size={18} />
                  </div>
                  <div>
                    <h2 className="civic-section-title text-base font-bold text-slate-800 dark:text-slate-100">Legal assessment</h2>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 pl-4">
                      {statutoryFindings.length} statutory requirements checked
                      {(session.active_clarification || needsDetectedContextConfirmation) && (
                        <span className="text-amber-600 dark:text-amber-400 font-medium"> • Officer confirmation required</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Categorical findings badge counters */}
                {hasAnalysis && (
                  <div className="flex flex-wrap items-center justify-end gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 rounded">
                      {passCount} Compliant
                    </span>
                    <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 rounded">
                      {failCount} Non-compliant
                    </span>
                    <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800 rounded">
                      {reviewCount} Review
                    </span>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 rounded">
                      {notApplicableCount} Not applicable
                    </span>
                  </div>
                )}
              </div>
              
              {needsDetectedContextConfirmation ? (
                <DetectedPackageContextCard
                  session={session}
                  disabled={isFinalized}
                  saving={contextUpdating}
                  onSave={handleUpdateContext}
                />
              ) : session.active_clarification && !isFinalized ? (
                <div className="mt-3 p-3.5 bg-indigo-50/50 border border-indigo-200 dark:bg-indigo-950/30 dark:border-indigo-800/60 rounded-xl space-y-2.5">
                  <div className="flex items-start gap-2">
                    <div className="p-1 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-lg shrink-0 mt-0.5">
                      <HelpCircle className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                         Officer confirmation required: {session.active_clarification.title}
                      </h3>
                      {session.active_clarification.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {session.active_clarification.description}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {session.active_clarification.options.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => handleUpdateContext(opt.context_updates)}
                        disabled={contextUpdating || isFinalized}
                        className={`px-3 py-1 text-xs font-medium rounded-lg border transition-all ${
                          opt.id === 'NOT_SURE'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                            : 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/80 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 dark:hover:text-white shadow-sm'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : session.required_context?.length > 0 && !isFinalized ? (
                <div className="mt-3 p-2.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] text-slate-500 dark:text-slate-400">
                    Take the remaining photographs or use “View additional context” if an officer correction is required.
                </div>
              ) : null}
              
              <div className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-3">
                <button 
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen(!advancedOpen)}
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
                >
                  {advancedOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  Inspection context {isFinalized && '(Read-only)'}
                </button>
                
                {advancedOpen && (isFinalized ? (
                  <div className="mt-3 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Inspection context</h3>
                  <dl className="mt-3 grid grid-cols-1 gap-px overflow-hidden border border-slate-200 bg-slate-200 text-xs sm:grid-cols-2">
                    {[
                      ['Officer-provided product origin classification', session.product_origin],
                      ['Regulatory category', session.regulatory_product_class],
                      ['Date regulatory regime', session.date_regulatory_regime],
                      ['Date exemption context', session.date_package_exemption],
                      ['Electronic status', session.is_electronic],
                      ['Package structure', session.package_structure],
                      ['Alcohol context', session.alcohol_context],
                      ...(session.regulatory_product_class === 'FOOD' ? foodQuestions.map(([key, label]) =>
                        [label, session.food_context?.[key] == null ? 'UNKNOWN' : session.food_context[key] ? 'YES' : 'NO']
                      ) : []),
                    ].map(([label, value]) => (
                      <div key={label} className="bg-white p-3">
                        <dt className="text-[11px] font-semibold text-slate-500">{label}</dt>
                        <dd className="mt-1 font-bold text-slate-900">{translateEnum(value || 'UNKNOWN')}</dd>
                      </div>
                    ))}
                  </dl>
                  {session.package_information_review && (
                    <p className="text-xs text-slate-600">
                      Confirmed by <strong>{session.package_information_review.reviewed_by_username}</strong>
                      {session.package_information_review.reviewed_at
                        ? ` on ${new Date(session.package_information_review.reviewed_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`
                        : ''}. Finalized package record is immutable.
                    </p>
                  )}
                  </div>
                ) : (
                  <InspectionContextEditor session={session} saving={contextUpdating} onChange={handleUpdateContext} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Desktop right column: package information, evidence and technical details */}
        <div className="inspection-workspace-column">
          
          {hasAnalysis && (
            <div id="package-information-section" tabIndex={-1} className="workspace-package-information scroll-mt-24">
              <PackageInformationCard
                session={session}
                review={session.package_information_review}
                views={activePlan?.views}
                onLocate={locateEvidence}
                savingReview={reviewSaving}
                onReviewed={handleConfirmPackageInformation}
                onCorrect={handleCorrectCandidate}
                isFinalized={isFinalized}
              />
            </div>
          )}

          {/* Optional advanced evidence and technical traceability */}
          <details className="workspace-details rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 px-5 py-4 text-sm font-bold text-slate-800 dark:text-slate-100">
              <span>View details</span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Evidence and technical checks</span>
            </summary>
            <div className="border-t border-slate-200 p-4 dark:border-slate-700">
              <EvidenceInspectorPanel
                ruleEvaluations={session.rule_evaluations || []}
                aggregatedCandidates={session.aggregated_candidates || []}
                captures={session.captures || []}
                onSelectEvidence={(ids, capture, view, _, field, origin) => locateEvidence(ids, capture, view, field, origin)}
                regulatoryProductClass={session.regulatory_product_class || 'UNKNOWN'}
                productOrigin={session.product_origin || 'UNKNOWN'}
                foodLabelEvaluations={session.food_label_evaluations || []}
                referenceDate={session.reference_date}
              />
            </div>
          </details>
        </div>
      </div>

      <PackagePresentationChecks visualRuleEvaluations={session.visual_rule_evaluations || []} />

      <div
        id="mobile-primary-action"
        className="fixed inset-x-0 bottom-[68px] z-30 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 lg:hidden"
        role="region"
        aria-label="Primary inspection action"
      >
        <div className="mx-auto max-w-2xl">
          {isFinalized ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  await downloadReportPdf(session.inspection_id);
                } catch (err) {
                  setError(getOfficerError(err, 'Could not download the finalized report. Please retry.'));
                }
              }}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-base font-bold text-white"
            >
              <Download size={19} /> Download finalized report
            </button>
          ) : readyToReviewReport ? (
            <button
              type="button"
              onClick={openFinalizeDialog}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-base font-bold text-white"
            >
              <CheckSquare size={19} /> Review and finalize report
            </button>
          ) : firstPendingViewId && isOnline ? (
            <button
              type="button"
              onClick={() => handleRetryUpload(firstPendingViewId)}
              disabled={uploadingView === firstPendingViewId}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-base font-bold text-white disabled:opacity-60"
            >
              <RefreshCw className={uploadingView === firstPendingViewId ? 'animate-spin' : ''} size={19} /> Retry waiting photograph
            </button>
          ) : needsDetectedContextConfirmation ? (
            <button type="button" className="min-h-12 w-full bg-indigo-600 text-sm font-semibold text-white"
              onClick={() => scrollToWorkflowSection('assessment-section')}>
              Review detected context
            </button>
          ) : hasAnalysis && !packageInfoReviewed ? (
            <button
              type="button"
              onClick={() => scrollToWorkflowSection('package-information-section')}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-base font-bold text-white"
            >
              <CheckCircle2 size={19} /> Review package information
            </button>
          ) : (
            <button
              type="button"
              onClick={() => scrollToWorkflowSection('package-photo-section')}
              className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-base font-bold text-white"
            >
              <Camera size={19} /> Continue photographs
            </button>
          )}
        </div>
      </div>

      {correctionItem && (
        <DeclarationCorrectionModal
          item={correctionItem}
          imageUrls={imageUrls}
          captures={session.captures || []}
          saving={correctionSaving}
          error={correctionError}
          onClose={() => {
            if (!correctionSaving) setCorrectionItem(null);
          }}
          onSubmit={handleSubmitCorrection}
        />
      )}

      {/* Finalization Modal */}
      {showFinalizeModal && (
        <FinalizationDialog
          session={session} statutoryFindings={statutoryFindings}
          failCount={failCount} advisoryReviewCount={advisoryReviewCount}
          error={error} finalizing={finalizing}
          reportApproved={reportApproved} setReportApproved={setReportApproved}
          handleFinalize={handleFinalize}
          onClose={() => { setReportApproved(false); setShowFinalizeModal(false); }}
        />
      )}
    </main>
  );
};

export default MultiViewInspection;
