import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CHANNEL_LABELS,
  formatDate,
  sanitizeDisplayUrl,
  type PublicAlert,
  type ScamCategory,
} from '../types';
import { getRuleById } from '../lib/scamRules';
import { RiskText, VerdictText } from './VerdictText';

interface AlertBoardProps {
  alerts: PublicAlert[];
  loading: boolean;
  isAdmin: boolean;
  onSeedSample?: () => Promise<void>;
  seeding?: boolean;
  onStartReport: () => void;
  onOpenCluster?: (clusterId: string) => void;
}

const CATEGORY_OPTIONS: Array<{ value: ScamCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All Alerts' },
  { value: 'internship', label: 'Internship' },
  { value: 'fee', label: 'Tuition & Fee' },
  { value: 'scholarship', label: 'Scholarship' },
  { value: 'account', label: 'Account & IT' },
  { value: 'housing', label: 'Housing' },
];

export function AlertBoard({
  alerts,
  loading,
  isAdmin,
  onSeedSample,
  seeding,
  onStartReport,
  onOpenCluster,
}: AlertBoardProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ScamCategory | 'all'>('all');
  const [verdictFilter, setVerdictFilter] = useState<'all' | 'scam' | 'suspicious'>('all');
  const [selected, setSelected] = useState<PublicAlert | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (category !== 'all' && alert.category !== category) return false;
      if (verdictFilter !== 'all' && alert.verdict !== verdictFilter) return false;
      if (!q) return true;
      return (
        alert.title.toLowerCase().includes(q) ||
        alert.domain.toLowerCase().includes(q) ||
        alert.excerpt.toLowerCase().includes(q) ||
        CATEGORY_LABELS[alert.category].toLowerCase().includes(q)
      );
    });
  }, [alerts, search, category, verdictFilter]);

  const totalScams = useMemo(() => alerts.filter((a) => a.verdict === 'scam').length, [alerts]);
  const totalReportsGrouped = useMemo(
    () => alerts.reduce((sum, a) => sum + (a.reportCount || 1), 0),
    [alerts]
  );

  function copyWarning(alert: PublicAlert) {
    const text = [
      `Campus Scam Alert — ${alert.title}`,
      `Verdict: ${alert.verdict.toUpperCase()} (${CATEGORY_LABELS[alert.category]})`,
      alert.domain ? `Flagged domain: ${alert.domain}` : '',
      alert.excerpt,
      `Reviewer guidance: ${alert.reviewerNote || 'Do not click links, share OTPs, or send payment.'}`,
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(alert.alertId);
      setTimeout(() => setCopiedId((curr) => (curr === alert.alertId ? null : curr)), 2000);
    });
  }

  return (
    <div className="space-y-6">
      {/* Editorial Campus Header */}
      <section className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[210px] flex items-end">
        <img
          src="/src/assets/images/hero_campus_desk_1797662286645.jpg"
          alt="Modern university campus courtyard"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/55 to-slate-900/20" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-slate-200 mb-2">
              Public Campus Advisory Board
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight headline-balance">
              Verified scam warnings before they reach your inbox
            </h1>
            <p className="mt-2 text-sm text-slate-200 leading-relaxed max-w-xl">
              Review confirmed fake internships, tuition notices, and scholarship traps reported by students and verified by campus reviewers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 shrink-0 text-white">
            <div>
              <div className="text-2xl font-semibold tabular-nums font-mono">{totalScams}</div>
              <div className="text-xs text-slate-300">Confirmed scams</div>
            </div>
            <div className="h-8 w-px bg-white/20" aria-hidden="true" />
            <div>
              <div className="text-2xl font-semibold tabular-nums font-mono">{totalReportsGrouped}</div>
              <div className="text-xs text-slate-300">Matched reports</div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCategory(opt.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                category === opt.value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0">
            {(
              [
                ['all', 'All verdicts'],
                ['scam', 'Scam'],
                ['suspicious', 'Suspicious'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setVerdictFilter(val)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  verdictFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search domains or keywords..."
              aria-label="Search public scam alerts"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
            />
          </div>
        </div>
      </div>

      {/* Alert List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="p-6 animate-pulse space-y-3">
                <div className="h-4 w-48 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-4 w-full bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center max-w-lg mx-auto">
            <ShieldAlert className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900 mb-1">
              {alerts.length === 0 ? 'No published alerts yet' : 'No alerts match your filters'}
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              {alerts.length === 0
                ? 'Verified scams approved by campus reviewers appear here automatically so everyone can stay warned.'
                : 'Try adjusting your search keywords or switching the category filter back to All Alerts.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStartReport}
                className="px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
              >
                Report a message
              </button>
              {alerts.length === 0 && isAdmin && onSeedSample && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedSample}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'Loading sample dataset...' : 'Load sample campus alerts'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filtered.map((alert) => (
              <article
                key={alert.alertId}
                className="p-5 sm:p-6 hover:bg-slate-50/75 transition-colors cursor-pointer"
                onClick={() => setSelected(alert)}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <VerdictText verdict={alert.verdict} />
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[alert.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{CHANNEL_LABELS[alert.channel]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDate(alert.updatedAt || alert.createdAt)}</span>
                    </div>

                    <h2 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
                      {alert.title}
                    </h2>

                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-2 max-w-3xl">
                      {alert.excerpt}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                      {alert.domain && (
                        <span className="font-mono text-slate-700 truncate max-w-[260px]">
                          {alert.domain}
                        </span>
                      )}
                      <span className="tabular-nums font-medium text-slate-700">
                        {alert.reportCount} {alert.reportCount === 1 ? 'report' : 'grouped reports'}
                      </span>
                      <RiskText level={alert.riskLevel} />
                      <span className="tabular-nums">
                        {alert.warningRuleIds.length} warning {alert.warningRuleIds.length === 1 ? 'sign' : 'signs'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyWarning(alert);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedId === alert.alertId ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy warning
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Alert Detail Drawer / Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] overflow-y-auto p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  <VerdictText verdict={selected.verdict} />
                  <span aria-hidden="true">·</span>
                  <span>{CATEGORY_LABELS[selected.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{CHANNEL_LABELS[selected.channel]}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900 tracking-tight headline-balance">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0"
                aria-label="Close alert details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">What was reported</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{selected.excerpt}</p>
              </div>

              {(selected.sanitizedUrl || selected.domain) && (
                <div className="py-3 border-y border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-500 mb-0.5">Defanged link (safe to inspect)</div>
                    <div className="text-sm font-mono text-red-700 break-all">
                      {sanitizeDisplayUrl(selected.sanitizedUrl || selected.domain)}
                    </div>
                  </div>
                  {selected.clusterId && onOpenCluster && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenCluster(selected.clusterId);
                        setSelected(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d4ed8] hover:underline whitespace-nowrap shrink-0"
                    >
                      View {selected.reportCount} grouped reports
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {selected.reviewerNote && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Campus reviewer guidance</h3>
                  <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                    {selected.reviewerNote}
                  </p>
                </div>
              )}

              {selected.warningRuleIds.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">
                    Triggered warning signs ({selected.warningRuleIds.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {selected.warningRuleIds.map((ruleId) => {
                      const rule = getRuleById(ruleId);
                      if (!rule) return null;
                      return (
                        <div key={ruleId} className="p-3.5">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-sm font-medium text-slate-900">{rule.title}</span>
                            <span
                              className={`text-xs font-medium whitespace-nowrap ${
                                rule.severity === 'high'
                                  ? 'text-red-700'
                                  : rule.severity === 'medium'
                                    ? 'text-amber-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              {rule.severity === 'high' ? 'High' : rule.severity === 'medium' ? 'Medium' : 'Low'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">{rule.explanation}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selected.screenshotUrl && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">Attached screenshot</h3>
                  <img
                    src={selected.screenshotUrl}
                    alt="Evidence screenshot attached by reporter"
                    referrerPolicy="no-referrer"
                    className="max-h-72 rounded-lg border border-slate-200 object-contain bg-slate-50"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 tabular-nums">
                Updated {formatDate(selected.updatedAt || selected.createdAt)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyWarning(selected)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  {copiedId === selected.alertId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copiedId === selected.alertId ? 'Copied warning' : 'Copy safety warning'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
