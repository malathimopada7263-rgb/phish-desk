import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import {
  CATEGORY_LABELS,
  type LinkCluster,
  type PublicAlert,
  type ScamCategory,
} from '../types';
import { getRuleById } from '../lib/scamRules';
import { VerdictText } from './VerdictText';

interface TrendsDashboardProps {
  alerts: PublicAlert[];
  clusters: LinkCluster[];
  onStartReport: () => void;
}

const VERDICT_COLORS: Record<string, string> = {
  Scam: '#b91c1c',
  Suspicious: '#b45309',
  Safe: '#15803d',
};

export function TrendsDashboard({ alerts, clusters, onStartReport }: TrendsDashboardProps) {
  const totalReports = useMemo(
    () => Math.max(alerts.reduce((s, a) => s + a.reportCount, 0), clusters.reduce((s, c) => s + c.reportCount, 0)),
    [alerts, clusters]
  );

  const confirmedScams = useMemo(() => alerts.filter((a) => a.verdict === 'scam').length, [alerts]);
  const flaggedDomains = useMemo(() => new Set(clusters.map((c) => c.domain)).size, [clusters]);

  const categoryData = useMemo(() => {
    const counts = new Map<ScamCategory, number>();
    for (const a of alerts) {
      counts.set(a.category, (counts.get(a.category) || 0) + a.reportCount);
    }
    return Array.from(counts.entries())
      .map(([cat, reports]) => ({
        name: CATEGORY_LABELS[cat],
        reports,
      }))
      .sort((a, b) => b.reports - a.reports);
  }, [alerts]);

  const verdictData = useMemo(() => {
    let scam = 0;
    let suspicious = 0;
    let safe = 0;
    for (const a of alerts) {
      if (a.verdict === 'scam') scam += 1;
      else if (a.verdict === 'suspicious') suspicious += 1;
      else safe += 1;
    }
    return [
      { name: 'Scam', value: scam },
      { name: 'Suspicious', value: suspicious },
      { name: 'Safe', value: safe },
    ].filter((d) => d.value > 0);
  }, [alerts]);

  const topRules = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of alerts) {
      for (const rid of a.warningRuleIds) {
        counts.set(rid, (counts.get(rid) || 0) + 1);
      }
    }
    const maxVal = Math.max(1, ...Array.from(counts.values()));
    return Array.from(counts.entries())
      .map(([id, count]) => ({
        id,
        title: getRuleById(id)?.title || id,
        count,
        pct: Math.round((count / maxVal) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [alerts]);

  const topDomains = useMemo(() => {
    return [...clusters].sort((a, b) => b.reportCount - a.reportCount).slice(0, 6);
  }, [clusters]);

  if (alerts.length === 0 && clusters.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Campus Scam Trends</h1>
          <p className="text-sm text-slate-600 mt-1">
            Aggregated patterns across verified alerts and grouped campus links.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto">
          <BarChart3 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-900 mb-1">Not enough verified data yet</h2>
          <p className="text-sm text-slate-600 mb-5">
            Once campus reviewers publish scam alerts or load the sample campus dataset, category breakdowns and top red flags will appear here automatically.
          </p>
          <button
            type="button"
            onClick={onStartReport}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
          >
            Report a suspicious message
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Campus Scam Trends</h1>
        <p className="text-sm text-slate-600 mt-1">
          Live breakdown calculated from published campus advisories and normalized link clusters.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Matched reports</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{totalReports}</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Confirmed scams</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-red-700 mt-1">{confirmedScams}</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Published advisories</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{alerts.length}</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Unique flagged domains</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">{flaggedDomains}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Bar Chart */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Reports by category</h2>
          <p className="text-xs text-slate-500 mb-5">Weighted by grouped duplicate reports per campaign</p>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} margin={{ top: 4, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="reports" name="Reports" fill="#1d4ed8" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Verdict Split */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Verdict distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Published alerts grouped by reviewer decision</p>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={verdictData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {verdictData.map((entry) => (
                    <Cell key={entry.name} fill={VERDICT_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 pt-2 text-xs text-slate-700">
            {verdictData.map((d) => (
              <div key={d.name} className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: VERDICT_COLORS[d.name] || '#64748b' }}
                  aria-hidden="true"
                />
                <span>{d.name}</span>
                <span className="font-mono tabular-nums font-semibold">{d.value}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Warning Signs */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Most common warning signs</h2>
          <p className="text-xs text-slate-500 mb-5">Rule triggers observed across published alerts</p>
          <div className="space-y-4">
            {topRules.map((rule) => (
              <div key={rule.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 truncate">{rule.title}</span>
                  <span className="font-mono tabular-nums text-slate-600 shrink-0">{rule.count}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#1d4ed8] rounded-full" style={{ width: `${rule.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Top Flagged Domains */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-6 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Most reported domains</h2>
            <p className="text-xs text-slate-500 mt-0.5">Highest-volume link clusters tracked on campus</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-6">Domain</th>
                  <th className="py-2.5 px-4">Verdict</th>
                  <th className="py-2.5 px-6 text-right">Reports</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {topDomains.map((d) => (
                  <tr key={d.clusterId}>
                    <td className="py-3 px-6 font-mono text-slate-900 truncate max-w-[220px]">{d.domain}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <VerdictText verdict={d.verdict} />
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {d.reportCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
