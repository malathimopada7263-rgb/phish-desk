import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CATEGORY_LABELS,
  CHANNEL_LABELS,
  formatDate,
  sanitizeDisplayUrl,
  type FinalVerdict,
  type ReportStatus,
  type ScamReport,
} from '../types';
import { getRuleById } from '../lib/scamRules';
import { AuthGate } from './AuthGate';
import { RiskText, StatusText, VerdictText } from './VerdictText';

interface ReviewQueueProps {
  reports: ScamReport[];
  isAdmin: boolean;
  adminUid: string | null;
  signedIn: boolean;
  onSignIn: () => void;
  signingIn?: boolean;
}

export function ReviewQueue({
  reports,
  isAdmin,
  adminUid,
  signedIn,
  onSignIn,
  signingIn,
}: ReviewQueueProps) {
  const [filter, setFilter] = useState<'pending' | 'all' | 'resolved'>('pending');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [verdictDraft, setVerdictDraft] = useState<FinalVerdict>('scam');
  const [statusDraft, setStatusDraft] = useState<ReportStatus>('resolved');
  const [noteDraft, setNoteDraft] = useState('');
  const [publishAlert, setPublishAlert] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (filter === 'pending') return r.verdict === 'pending' || r.status !== 'resolved';
      if (filter === 'resolved') return r.status === 'resolved';
      return true;
    });
  }, [reports, filter]);

  const activeReport = useMemo(() => {
    if (!activeId) return filtered[0] || null;
    return reports.find((r) => r.id === activeId) || filtered[0] || null;
  }, [reports, filtered, activeId]);

  if (!signedIn) {
    return (
      <AuthGate
        title="Campus Reviewer Queue"
        description="Authorized reviewers sign in here to inspect submitted reports, evaluate rule-based and AI warning signs, assign safe / suspicious / scam verdicts, and publish confirmed alerts."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
        <div className="flex items-center gap-2.5 text-slate-900 font-semibold text-lg mb-2">
          <ShieldAlert className="w-5 h-5 text-amber-700" />
          Reviewer privileges required
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your current account does not have campus reviewer permissions. Only verified administrators can issue public verdicts and publish warnings to the Public Alert Board. You can continue submitting messages and tracking your own reports in <strong className="font-medium text-slate-900">My Reports</strong>.
        </p>
      </div>
    );
  }

  function selectReport(r: ScamReport) {
    setActiveId(r.id);
    setVerdictDraft(r.verdict === 'pending' ? (r.aiVerdict || (r.warningCount >= 2 ? 'scam' : 'suspicious')) : r.verdict);
    setStatusDraft(r.status === 'submitted' ? 'resolved' : r.status);
    setNoteDraft(r.reviewerNote || '');
    setPublishAlert(true);
    setFeedback('');
  }

  async function saveVerdict() {
    if (!activeReport || !adminUid) return;
    setSaving(true);
    setFeedback('');
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'reports', activeReport.id), {
        status: statusDraft,
        verdict: verdictDraft,
        reviewerNote: noteDraft.trim().slice(0, 800),
        reviewedByUid: adminUid,
        updatedAt: serverTimestamp(),
      });

      let clusterReportCount = 1;
      if (activeReport.clusterId) {
        const clusterRef = doc(db, 'linkClusters', activeReport.clusterId);
        const clusterSnap = await getDoc(clusterRef);
        if (clusterSnap.exists()) {
          const data = clusterSnap.data();
          clusterReportCount = typeof data.reportCount === 'number' ? data.reportCount : 1;
          batch.update(clusterRef, {
            verdict: verdictDraft,
            isPublic: verdictDraft === 'scam' || (verdictDraft === 'suspicious' && publishAlert),
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (publishAlert && (verdictDraft === 'scam' || verdictDraft === 'suspicious')) {
        const alertId = `alert-${activeReport.id}`;
        const alertRef = doc(db, 'publicAlerts', alertId);
        const alertSnap = await getDoc(alertRef);
        const excerpt = (activeReport.messageText || activeReport.title).slice(0, 600);
        if (alertSnap.exists()) {
          batch.update(alertRef, {
            title: activeReport.title.slice(0, 140),
            category: activeReport.category,
            channel: activeReport.channel,
            domain: activeReport.domain.slice(0, 253),
            sanitizedUrl: (activeReport.normalizedUrl || activeReport.rawUrl).slice(0, 500),
            clusterId: activeReport.clusterId,
            excerpt,
            warningRuleIds: activeReport.warningRuleIds.slice(0, 15),
            riskLevel: activeReport.riskLevel,
            verdict: verdictDraft,
            reportCount: Math.max(1, clusterReportCount),
            reviewerNote: noteDraft.trim().slice(0, 800),
            screenshotUrl: activeReport.screenshotUrl.slice(0, 500),
            isPublished: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(alertRef, {
            alertId,
            title: activeReport.title.slice(0, 140),
            category: activeReport.category,
            channel: activeReport.channel,
            domain: activeReport.domain.slice(0, 253),
            sanitizedUrl: (activeReport.normalizedUrl || activeReport.rawUrl).slice(0, 500),
            clusterId: activeReport.clusterId,
            excerpt,
            warningRuleIds: activeReport.warningRuleIds.slice(0, 15),
            riskLevel: activeReport.riskLevel,
            verdict: verdictDraft,
            reportCount: Math.max(1, clusterReportCount),
            reviewerNote: noteDraft.trim().slice(0, 800),
            screenshotUrl: activeReport.screenshotUrl.slice(0, 500),
            sourceReportId: activeReport.id,
            isPublished: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      setFeedback(
        publishAlert && verdictDraft !== 'safe'
          ? `Verdict saved as "${verdictDraft}" and published to the Public Alert Board.`
          : `Verdict saved as "${verdictDraft}".`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reports/${activeReport.id}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Reviewer Queue</h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect incoming student reports, verify warning signs, and issue safe, suspicious, or scam verdicts.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
          {(
            [
              ['pending', 'Needs Review'],
              ['resolved', 'Resolved'],
              ['all', 'All Reports'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <ClipboardCheck className="w-8 h-8 text-emerald-600 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-900 mb-1">Queue is clear</h2>
          <p className="text-sm text-slate-600">No reports currently match the selected review filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Queue List */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {filtered.map((rep) => {
              const selected = activeReport?.id === rep.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => selectReport(rep)}
                  className={`w-full text-left p-4 transition-colors block ${
                    selected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                    <VerdictText verdict={rep.verdict} />
                    <span className="tabular-nums">{formatDate(rep.createdAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">{rep.title}</div>
                  <div className="flex items-center gap-2 text-xs text-slate-600 mt-1">
                    <span>{CATEGORY_LABELS[rep.category]}</span>
                    <span aria-hidden="true">·</span>
                    <RiskText level={rep.riskLevel} />
                    <span aria-hidden="true">·</span>
                    <StatusText status={rep.status} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Inspector & Verdict Form */}
          {activeReport && (
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="pb-4 border-b border-slate-200 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <VerdictText verdict={activeReport.verdict} />
                  <span aria-hidden="true">·</span>
                  <span>{CATEGORY_LABELS[activeReport.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{CHANNEL_LABELS[activeReport.channel]}</span>
                  <span aria-hidden="true">·</span>
                  <span>Submitted by {activeReport.reporterName}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900">{activeReport.title}</h2>
              </div>

              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Message content</h3>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                    {activeReport.messageText || 'No message text provided.'}
                  </p>
                </div>

                {(activeReport.rawUrl || activeReport.senderHandle) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs py-2 border-y border-slate-200">
                    <div>
                      <span className="text-slate-500 block mb-0.5">Sender</span>
                      <span className="font-mono text-slate-800 break-all">{activeReport.senderHandle || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-0.5">Defanged URL</span>
                      <span className="font-mono text-red-700 break-all">
                        {activeReport.rawUrl ? sanitizeDisplayUrl(activeReport.rawUrl) : '—'}
                      </span>
                    </div>
                  </div>
                )}

                {activeReport.warningRuleIds.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                      Rule warnings ({activeReport.warningRuleIds.length})
                    </h3>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700">
                      {activeReport.warningRuleIds.map((rid) => {
                        const r = getRuleById(rid);
                        return r ? <span key={rid}>• {r.title}</span> : null;
                      })}
                    </div>
                  </div>
                )}

                {activeReport.aiSummary && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-slate-800">
                      AI review suggested: {activeReport.aiVerdict || 'review'}
                    </div>
                    <p className="text-slate-600 leading-relaxed">{activeReport.aiSummary}</p>
                  </div>
                )}

                {activeReport.screenshotUrl && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Screenshot evidence</h3>
                    <img
                      src={activeReport.screenshotUrl}
                      alt="Evidence screenshot"
                      referrerPolicy="no-referrer"
                      className="max-h-64 rounded-lg border border-slate-200 object-contain bg-slate-50"
                    />
                  </div>
                )}
              </div>

              {/* Decision Controls */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Reviewer verdict</label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/70 rounded-lg">
                      {(['safe', 'suspicious', 'scam'] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setVerdictDraft(v)}
                          className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                            verdictDraft === v
                              ? v === 'scam'
                                ? 'bg-red-700 text-white'
                                : v === 'suspicious'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-emerald-700 text-white'
                              : 'text-slate-700 hover:text-slate-900'
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="review-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Tracking status
                    </label>
                    <select
                      id="review-status"
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value as ReportStatus)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
                    >
                      <option value="submitted">Submitted</option>
                      <option value="under_review">Under review</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="review-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Guidance note (shown to reporter &amp; public alert board)
                  </label>
                  <textarea
                    id="review-note"
                    rows={3}
                    maxLength={800}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Explain how students can verify or stay safe..."
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
                  />
                </div>

                {verdictDraft !== 'safe' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishAlert}
                      onChange={(e) => setPublishAlert(e.target.checked)}
                      className="rounded border-slate-300 text-[#1d4ed8] focus:ring-[#1d4ed8]"
                    />
                    Publish alert to the Public Alert Board and make its link cluster visible
                  </label>
                )}

                {feedback && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{feedback}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={saveVerdict}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {saving ? 'Saving verdict...' : 'Save verdict'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
