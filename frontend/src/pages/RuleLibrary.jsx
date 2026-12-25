import { useState, useEffect, useCallback } from 'react';
import { BookOpen, Search, Filter, Calendar, ShieldAlert } from 'lucide-react';
import { getRuleLibrary } from '../services/api';

export default function RuleLibrary() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [referenceDate, setReferenceDate] = useState(() => new Date().toISOString().slice(0, 10));

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getRuleLibrary({
        domain: domainFilter,
        search: searchQuery,
        reference_date: referenceDate,
      });
      setRules(data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Failed to retrieve rule library.');
    } finally {
      setLoading(false);
    }
  }, [domainFilter, searchQuery, referenceDate]);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  return (
    <main className="portal-page library-page py-6 sm:py-8">
      <header className="register-heading mb-4">
        <h1 className="flex items-center gap-2 font-bold"><BookOpen size={22} aria-hidden /> Rule Library</h1>
        <p className="mt-1 text-sm text-slate-600">Search Legal Metrology and FSSAI provisions for the selected reference date.</p>
      </header>

      <div className="portal-card mb-6 p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_250px_220px]">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="field-label" htmlFor="rule-search">Keywords or provision</label>
            <span className="relative block">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input id="rule-search"
                type="search"
                placeholder="Search keywords, provisions, rules…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-11 pr-4 text-sm text-slate-800 focus:outline-none dark:bg-slate-900/60 dark:text-slate-200"
              />
            </span>
          </div>

          <div>
            <label className="field-label" htmlFor="rule-filter">Regulatory domain</label>
            <span className="relative block">
              <Filter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <select id="rule-filter"
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="w-full cursor-pointer rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-800 focus:outline-none dark:bg-slate-900/60 dark:text-slate-200"
              >
                <option value="">All Domains</option>
                <option value="LEGAL_METROLOGY">Legal Metrology</option>
                <option value="FOOD_LABEL_FSSAI">Food Label / FSSAI</option>
              </select>
            </span>
          </div>

          <div>
            <label className="field-label" htmlFor="rule-calendar">Reference date</label>
            <span className="relative block">
              <Calendar aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input id="rule-calendar"
                type="date"
                value={referenceDate}
                onChange={(e) => setReferenceDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-800 focus:outline-none dark:bg-slate-900/60 dark:text-slate-200"
              />
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="portal-card py-14 text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-[3px] border-slate-200 border-t-[#087f83]"></div>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">Retrieving statutory provisions…</p>
        </div>
      ) : error ? (
        <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-red-50 p-6 text-center shadow-sm dark:border-red-900 dark:bg-red-950/20">
          <ShieldAlert className="mx-auto mb-2.5 text-red-500 dark:text-red-400" size={32} />
          <p className="text-sm font-semibold text-red-800 dark:text-red-200">{error}</p>
          <button type="button" className="mt-3 border px-4 font-semibold" onClick={fetchRules}>Retry</button>
        </div>
      ) : rules.length === 0 ? (
        <div className="portal-card py-14 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-semibold text-slate-600 dark:text-slate-400">No statutory rules found matching the current filters.</p>
        </div>
      ) : (
        <section className="portal-result-reveal grid grid-cols-1 gap-4">
          <h2 role="status" className="font-semibold text-slate-700">{rules.length} {rules.length === 1 ? 'provision' : 'provisions'}</h2>
          {rules.map((rule) => (
            <article key={rule.chunk_id} className="portal-card rule-entry">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-[6px] border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-extrabold tabular-nums text-slate-800 dark:bg-slate-700 dark:text-slate-200">{rule.provision_number}</span>
                    <h3 className="text-lg font-extrabold leading-6 text-[#102a43] dark:text-white">{rule.title}</h3>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <span className={`status-badge ${
                    rule.regulatory_domain === 'LEGAL_METROLOGY'
                      ? 'border-[#bfd3e2] bg-[#eef6f8] text-[#163a5f]'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}>
                    {rule.regulatory_domain === 'LEGAL_METROLOGY' ? 'Legal Metrology' : 'Food Label / FSSAI'}
                  </span>
                  <span className={`status-badge ${
                    rule.status === 'Current'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}>
                    {rule.status}
                  </span>
                </div>
              </div>

              <div className="rule-text">
                <p className="text-sm leading-7 text-slate-800 dark:text-slate-200">{rule.content}</p>
              </div>

              <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-3 text-sm text-slate-600 dark:text-slate-400">
                <div><span className="font-bold text-slate-700 dark:text-slate-300">Official source:</span> {rule.official_source}</div>
                <div className="tabular-nums"><span className="font-bold text-slate-700 dark:text-slate-300">Effective from:</span> {rule.effective_from}</div>
              </div>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
