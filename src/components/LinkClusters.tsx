import { useMemo, useState } from 'react';
import { Link2, Search, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatDate,
  sanitizeDisplayUrl,
  type LinkCluster,
  type ScamReport,
} from '../types';
import { VerdictText } from './VerdictText';

interface LinkClustersProps {
  clusters: LinkCluster[];
  myReports: ScamReport[];
  isAdmin: boolean;
  focusClusterId?: string | null;
  onClearFocus?: () => void;
  onStartReport: () => void;
}

export function LinkClusters({
  clusters,
  myReports,
  isAdmin,
  focusClusterId,
  onClearFocus,
  onStartReport,
}: LinkClustersProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'count' | 'recent'>('count');
  const [selectedId, setSelectedId] = useState<string | null>(focusClusterId || null);

  // Merge public clusters + any private pending clusters the student themselves reported
  const combined = useMemo(() => {
    const map = new Map<string, LinkCluster>();
    for (const c of clusters) {
      map.set(c.clusterId, c);
    }
    for (const r of myReports) {
      if (r.clusterId && !map.has(r.clusterId)) {
        map.set(r.clusterId, {
          clusterId: r.clusterId,
          normalizedUrl: r.normalizedUrl,
          domain: r.domain,
          lastCategory: r.category,
          latestTitle: r.title,
          reportCount: 1,
          verdict: r.verdict,
          isPublic: false,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        });
      }
    }
    return Array.from(map.values());
  }, [clusters, myReports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = combined.filter((c) => {
      if (!q) return true;
      return (
        c.domain.toLowerCase().includes(q) ||
        c.normalizedUrl.toLowerCase().includes(q) ||
        c.latestTitle.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      if (sortBy === 'count') return b.reportCount - a.reportCount;
      const tA = a.updatedAt?.seconds || 0;
      const tB = b.updatedAt?.seconds || 0;
      return tB - tA;
    });
  }, [combined, search, sortBy]);

  const activeCluster = useMemo(() => {
    const targetId = selectedId || focusClusterId;
    if (!targetId) return null;
    return combined.find((c) => c.clusterId === targetId) || null;
  }, [combined, selectedId, focusClusterId]);

  const matchingReports = useMemo(() => {
    if (!activeCluster) return [];
    return myReports.filter((r) => r.clusterId === activeCluster.clusterId);
  }, [activeCluster, myReports]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Grouped Link Clusters</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Reports with identical links are automatically normalized (tracking parameters removed) and grouped here to spotlight spreading campus campaigns.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setSortBy('count')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortBy === 'count' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Most reported
            </button>
            <button
              type="button"
              onClick={() => setSortBy('recent')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sortBy === 'recent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recent
            </button>
          </div>
          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter domain..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
            />
          </div>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center max-w-md mx-auto">
            <Link2 className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900 mb-1">No grouped links yet</h2>
            <p className="text-sm text-slate-600 mb-5">
              When students submit suspicious URLs, duplicates are grouped into a single campaign record here.
            </p>
            <button
              type="button"
              onClick={onStartReport}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
            >
              Submit a link
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Domain &amp; Campaign</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Verdict</th>
                  <th className="py-3 px-4 text-right">Reports</th>
                  <th className="py-3 px-4 text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((cluster) => (
                  <tr
                    key={cluster.clusterId}
                    onClick={() => setSelectedId(cluster.clusterId)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4 max-w-[380px]">
                      <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                        {cluster.domain}
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">{cluster.latestTitle}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {CATEGORY_LABELS[cluster.lastCategory]}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <VerdictText verdict={cluster.verdict} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {cluster.reportCount}
                    </td>
                    <td className="py-3.5 px-4 text-right text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(cluster.updatedAt || cluster.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeCluster && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          onClick={() => {
            setSelectedId(null);
            onClearFocus?.();
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[85vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <VerdictText verdict={activeCluster.verdict} />
                  <span aria-hidden="true">·</span>
                  <span>{activeCluster.isPublic ? 'Published cluster' : 'Private / awaiting review'}</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 break-words">{activeCluster.latestTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  onClearFocus?.();
                }}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0"
                aria-label="Close cluster details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 mb-1">Normalized URL (defanged)</div>
                <div className="font-mono text-xs text-red-700 bg-slate-50 border border-slate-200 rounded-lg p-3 break-all">
                  {sanitizeDisplayUrl(activeCluster.normalizedUrl)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 py-3 border-y border-slate-200 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Grouped reports</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                    {activeCluster.reportCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Category</div>
                  <div className="text-sm font-medium text-slate-900 mt-1">
                    {CATEGORY_LABELS[activeCluster.lastCategory]}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Last seen</div>
                  <div className="text-sm font-medium text-slate-900 tabular-nums mt-1">
                    {formatDate(activeCluster.updatedAt || activeCluster.createdAt)}
                  </div>
                </div>
              </div>

              {matchingReports.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">
                    {isAdmin ? 'Linked reports in database' : 'Your matching reports'} ({matchingReports.length})
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {matchingReports.map((rep) => (
                      <div key={rep.id} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 truncate">{rep.title}</span>
                          <span className="text-slate-500 tabular-nums shrink-0">{formatDate(rep.createdAt)}</span>
                        </div>
                        <div className="text-slate-600 line-clamp-2">{rep.messageText}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
