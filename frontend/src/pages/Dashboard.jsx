import { InspectorEnrollment } from '../components/auth/AuthPortal';
import ReportDownloads from '../components/ReportDownloads';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowRight, ClipboardList, FileCheck2, FileText, Plus, ShieldCheck, Users } from 'lucide-react';
import { getDashboardSummary } from '../services/api';

const lifecycleLabels = { DRAFT: 'Draft', IN_PROGRESS: 'In progress', READY_FOR_REVIEW: 'Awaiting review', FINALIZED: 'Finalized' };
const categoryLabel = (value) => ({ GENERIC_RETAIL_PACKAGE: 'Retail package', FOOD: 'Food product', COSMETIC: 'Cosmetic product', DRUG: 'Drug / medical product', NON_FOOD: 'Non-food product', UNKNOWN: 'Not specified' }[value] || value?.replaceAll('_', ' ').toLowerCase() || 'Not specified');
const formatDate = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';
const disposition = (item) => {
  if (item.lifecycle_status === 'FINALIZED' && item.overall_disposition === 'INCOMPLETE_INSPECTION') return { label: 'Documented Review Items', className: 'bg-amber-50 text-amber-800 border-amber-200' };
  return ({
    VIOLATIONS_FOUND: { label: 'Non-Compliant', className: 'bg-red-50 text-red-800 border-red-200' },
    REVIEW_REQUIRED: { label: 'Officer review required', className: 'bg-amber-50 text-amber-800 border-amber-200' },
    NO_VIOLATIONS_DETECTED_IN_EVALUATED_SCOPE: { label: 'No violations detected', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    INCOMPLETE_INSPECTION: { label: 'Further evidence required', className: 'bg-slate-50 text-slate-700 border-slate-200' },
  })[item.overall_disposition];
};

function MetricCard({ label, value, note, icon: Icon, onClick, tone = 'navy' }) {
  const accentClass = {
    navy: 'border-t-[#475569]',
    green: 'border-t-[#278342]',
    red: 'border-t-[#b42318]',
    amber: 'border-t-[#b7791f]',
  }[tone];
  const valueClass = {
    navy: 'text-[#102a43]',
    green: 'text-[#278342]',
    red: 'text-[#b42318]',
    amber: 'text-[#92400e]',
  }[tone];
  const iconClass = {
    navy: 'text-[#475569]',
    green: 'text-[#278342]',
    red: 'text-[#b42318]',
    amber: 'text-[#b7791f]',
  }[tone];
  const className = `civic-grid-cell flex min-h-[116px] flex-col justify-between bg-white border-t-[3px] p-4 text-left ${accentClass} ${onClick ? 'cursor-pointer transition-colors hover:bg-slate-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#087f83]' : ''}`;
  const content = <>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-bold text-slate-600">{label}</span>
      <Icon size={16} className={`shrink-0 ${iconClass}`} aria-hidden="true" />
    </div>
    <div className="mt-2.5 flex items-baseline justify-between gap-3">
      <div className={`text-3xl font-extrabold tabular-nums tracking-tight leading-none ${valueClass}`}>{value ?? 0}</div>
      {onClick && <ArrowRight size={14} className="shrink-0 text-[#087f83]" aria-hidden="true" />}
    </div>
    <p className="mt-2 text-xs leading-4 text-slate-600">{note}</p>
  </>;

  return onClick
    ? <button type="button" onClick={onClick} className={className}>{content}</button>
    : <div className={className}>{content}</div>;
}

export default function Dashboard({ onStartNew, onOpenInspection, onNavigateToHistory }) {
  const [enrolling, setEnrolling] = useState(false);
  const [createdOfficer, setCreatedOfficer] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => { setLoading(true); setError(''); try { setData(await getDashboardSummary()); } catch (err) { setError(err.response?.data?.detail || err.message || 'The dashboard could not be loaded.'); } finally { setLoading(false); } }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return (
    <main className="portal-page py-16" aria-busy="true">
      <div className="portal-card mx-auto max-w-md p-8 text-center">
        <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-[#087f83]" />
        <p className="text-sm font-semibold text-slate-700">Loading inspection register…</p>
      </div>
    </main>
  );

  if (error) return (
    <main className="portal-page py-8" role="alert">
      <div className="portal-card flex items-center justify-between gap-4 border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <span className="flex items-center gap-2"><AlertCircle size={18} />{error}</span>
        <button type="button" onClick={load} className="border border-red-300 bg-white px-4 py-2 font-bold hover:bg-red-50">Retry</button>
      </div>
    </main>
  );

  const { workflow_counts: workflow = {}, compliance_counts: compliance = {}, attention_counts: attention = {}, report_counts: reports = {}, recent_inspections: recent = [], user_role: role, user_display_name: name, admin_metrics: admin } = data || {};
  const total = workflow.total || 0;
  const attentionTotal = attention.total_needing_attention ?? ((attention.violations_found || 0) + (attention.review_required || 0) + (attention.incomplete_inspection || 0));

  return <main className="portal-page dashboard-page space-y-5 py-5 sm:py-6">
    {/* Compact Civic Header Strip */}
    <header className="flex flex-col justify-between gap-4 border-b border-[#cbd5e1] pb-4 lg:flex-row lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="civic-section-title text-2xl font-extrabold tracking-tight text-[#102a43]">Inspection Dashboard</h1>
          <span className="rounded border border-[#cbd5e1] bg-white px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#087f83]">
            {role === 'ADMIN' ? 'Admin oversight' : 'Officer workspace'}
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-5 text-slate-600">
          Packaged commodity inspections
          {name && <span className="ml-2 text-slate-500">· Signed in as <strong className="font-semibold text-[#102a43]">{name}</strong></span>}
        </p>
      </div>
      <div className="dashboard-actions flex shrink-0 flex-wrap items-center gap-2">
        <button type="button" onClick={() => onNavigateToHistory?.({})} className="min-h-11 rounded-[8px] border border-[#cbd5e1] bg-white px-4 py-2 text-sm font-bold text-[#102a43] transition-colors hover:bg-slate-50 cursor-pointer">Open register</button>
        <button type="button" onClick={onStartNew} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[8px] bg-[#102a43] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#163a5f] cursor-pointer"><Plus size={16} />Inspect product</button>
      </div>
    </header>

    {role === 'ADMIN' && admin && (
      <section className="portal-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="civic-section-title flex items-center gap-2 text-base font-extrabold tracking-tight text-[#102a43]"><Users size={16} className="text-[#087f83]" />Organisation overview</h2>
          <button type="button" aria-haspopup="dialog" className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-bold text-teal-800"
            onClick={() => { setCreatedOfficer(''); setEnrolling(true); }}>
            Create inspector account
          </button>
        </div>
        {createdOfficer && <p role="status" className="mt-3 text-sm text-teal-800">Inspector account created for {createdOfficer}.</p>}
        {enrolling && (
          <InspectorEnrollment onClose={() => setEnrolling(false)} onCreated={(username) => {
            setEnrolling(false);
            setCreatedOfficer(username);
            load();
          }} />
        )}
        <div className="mt-4 grid gap-px overflow-hidden rounded-[8px] border border-[#cbd5e1] bg-[#cbd5e1] sm:grid-cols-3">
          {[
            ['Registered inspectors', admin.total_inspectors],
            ['Active inspectors', admin.total_active_inspectors],
            ['System inspections', admin.total_system_inspections],
          ].map(([label, value]) => (
            <div key={label} className="bg-white px-4 py-3.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-600">{label}</p>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums tracking-tight text-[#102a43]">{value ?? 0}</p>
            </div>
          ))}
        </div>
      </section>
    )}

    <section aria-labelledby="overview-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="overview-title" className="civic-section-title text-lg font-extrabold tracking-tight text-[#102a43]">Inspection overview</h2>
          <p className="mt-0.5 pl-4 text-xs text-slate-600">Current inspection register</p>
        </div>
        <span className="rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-slate-700">{total} {total === 1 ? 'record' : 'records'}</span>
      </div>
      <div className="metric-strip grid grid-cols-2 gap-px overflow-hidden rounded-[8px] border border-[#cbd5e1] bg-[#cbd5e1] lg:grid-cols-4">
        <MetricCard label="Total inspections" value={total} note="All recorded inspections" icon={ClipboardList} onClick={() => onNavigateToHistory?.({})} />
        <MetricCard label="Compliant / Clear" value={compliance.compliant_clear} note="No confirmed violations or pending action" icon={FileCheck2} tone="green" />
        <MetricCard label="Non-Compliant" value={compliance.non_compliant} note="Confirmed statutory violations" icon={AlertCircle} tone="red" onClick={() => onNavigateToHistory?.({ disposition: 'VIOLATIONS_FOUND' })} />
        <MetricCard label="Needs Review" value={compliance.needs_review} note="Officer review or additional evidence required" icon={AlertTriangle} tone="amber" />
      </div>
    </section>

    <section className="portal-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbd5e1] bg-slate-50/70 px-5 py-3.5">
        <div>
          <h2 className="civic-section-title text-lg font-extrabold tracking-tight text-[#102a43]">Attention required</h2>
          <p className="mt-0.5 pl-4 text-xs text-slate-600">Select a category to open matching inspections.</p>
        </div>
        <span className="rounded-[6px] border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-extrabold tabular-nums text-amber-800">{attentionTotal} flagged</span>
      </div>
      <div className="attention-list grid gap-px bg-[#cbd5e1] md:grid-cols-3">
        {[
          ['Confirmed non-compliance', 'Violation', attention.violations_found, 'VIOLATIONS_FOUND', AlertCircle, 'status-violation', 'text-[#b42318]'],
          ['Officer review required', 'Review', attention.review_required, 'REVIEW_REQUIRED', AlertTriangle, 'status-review', 'text-[#92400e]'],
          ['Additional package evidence required', 'Incomplete', attention.incomplete_inspection, 'INCOMPLETE_INSPECTION', ShieldCheck, 'status-neutral', 'text-[#102a43]'],
        ].map(([label, badge, value, filter, Icon, badgeClass, countClass]) => (
          <button
            key={label}
            type="button"
            onClick={() => onNavigateToHistory?.({ disposition: filter })}
            className="civic-grid-cell flex flex-col justify-between gap-3 bg-white p-4 text-left transition-colors hover:bg-slate-50/90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#087f83]"
          >
            <div className="flex items-center justify-between gap-3">
              <span className={`status-badge ${badgeClass}`}>
                <Icon size={12} className="shrink-0" aria-hidden="true" />
                {badge}
              </span>
              <span className={`text-2xl font-extrabold tabular-nums leading-none ${countClass}`}>{value ?? 0}</span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <span className="text-sm font-bold leading-snug text-[#102a43]">{label}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#087f83]">
                Filter <ArrowRight size={13} aria-hidden="true" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>

    <section className="portal-card overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-[#cbd5e1] bg-slate-50/70 px-5 py-3.5">
        <div>
          <h2 className="civic-section-title text-lg font-extrabold tracking-tight text-[#102a43]">Recent inspections</h2>
          <p className="mt-0.5 pl-4 text-xs text-slate-600">Most recently updated records.</p>
        </div>
        <button type="button" onClick={() => onNavigateToHistory?.({})} className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-xs font-extrabold text-[#087f83] hover:bg-[#e8f6f5] cursor-pointer">View all <ArrowRight size={14} /></button>
      </div>

      {recent.length === 0 ? (
        <div className="p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><FileText /></div>
          <p className="mt-4 text-sm text-slate-600">No inspections have been recorded.</p>
          <button type="button" onClick={onStartNew} className="mt-4 bg-[#102a43] px-4 py-2 text-sm font-bold text-white hover:bg-[#163a5f]">Start inspection</button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table role="table" aria-label="Recent inspections" className="record-table w-full text-left text-sm">
            <thead role="rowgroup" className="bg-slate-50/90 text-xs uppercase tracking-[0.08em] text-slate-600">
              <tr role="row">
                <th role="columnheader" className="px-5 py-3.5">Product category</th>
                <th role="columnheader" className="px-4 py-3.5">Last updated</th>
                <th role="columnheader" className="px-4 py-3.5">Captures</th>
                <th role="columnheader" className="px-4 py-3.5">Workflow</th>
                <th role="columnheader" className="px-4 py-3.5">Finding</th>
                <th role="columnheader" className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="divide-y divide-slate-200">
              {recent.map((item) => {
                const finding = disposition(item);
                const finalized = item.lifecycle_status === 'FINALIZED';
                return (
                  <tr role="row" key={item.inspection_id}>
                    <td role="cell" data-label="Category" className="px-5 py-4 font-bold text-slate-900">
                      {categoryLabel(item.product_category)}
                      {item.created_by_username && <span className="mt-1 block text-xs font-normal text-slate-500">Inspector: {item.created_by_username}</span>}
                    </td>
                    <td role="cell" data-label="Updated" className="px-4 py-4 tabular-nums text-slate-600">{formatDate(item.updated_at)}</td>
                    <td role="cell" data-label="Captures" className="px-4 py-4 font-semibold tabular-nums text-slate-700">{item.capture_count ?? 0}</td>
                    <td role="cell" data-label="Workflow" className="px-4 py-4"><span className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">{lifecycleLabels[item.lifecycle_status] || 'Draft'}</span></td>
                    <td role="cell" data-label="Finding" className="px-4 py-4">{finding ? <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${finding.className}`}>{finding.label}</span> : <span className="text-xs text-slate-500">Not evaluated</span>}</td>
                    <td role="cell" data-label="Actions" className="px-5 py-4">
                      <div className="record-actions flex justify-end gap-2">
                        {item.has_report && <ReportDownloads inspectionId={item.inspection_id} compact />}
                        <button type="button" onClick={() => onOpenInspection(item.inspection_id)} className="bg-[#102a43] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#163a5f]">{finalized ? 'View record' : 'Continue'}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {(reports.generated || reports.available) != null && (
        <div className="border-t border-[#cbd5e1] bg-slate-50/80 px-5 py-3 text-xs text-slate-600">Finalized report register: <strong className="tabular-nums text-[#102a43]">{reports.generated ?? reports.available ?? 0}</strong></div>
      )}
    </section>
  </main>;
}
