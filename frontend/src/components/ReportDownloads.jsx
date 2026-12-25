import { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { downloadReportDocx, downloadReportPdf } from '../services/api';

export default function ReportDownloads({ inspectionId, compact = false }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function download(format, request) {
    if (busy) return;
    setBusy(format);
    setError('');
    try {
      await request(inspectionId);
    } catch (err) {
      setError(err.response?.status === 401
        ? 'Sign in again to download this report.'
        : `Could not download the ${format} report. Please try again.`);
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <button type="button" disabled={!!busy} onClick={() => download('PDF', downloadReportPdf)}
        aria-label="Download PDF" className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-60">
        <Download size={15} aria-hidden /> {compact ? 'PDF' : 'Download PDF'}
      </button>
      <button type="button" disabled={!!busy} onClick={() => download('Word', downloadReportDocx)}
        aria-label="Download Word" className="inline-flex items-center justify-center gap-1 rounded border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-60">
        <FileText size={15} aria-hidden /> {compact ? 'Word' : 'Download Word'}
      </button>
      {busy && <span role="status" className="col-span-full text-xs">Downloading {busy}…</span>}
      {error && <span role="alert" className="col-span-full basis-full whitespace-normal text-xs text-red-800 dark:text-red-300">{error}</span>}
    </>
  );
}
