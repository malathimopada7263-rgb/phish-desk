import { useState } from 'react';
import { FileText, Trash2, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CHANNEL_LABELS,
  formatDate,
  sanitizeDisplayUrl,
  type ReportStatus,
  type ScamReport,
} from '../types';
import { getRuleById } from '../lib/scamRules';
import { AuthGate } from './AuthGate';
import { RiskText, StatusText, VerdictText } from './VerdictText';

interface MyReportsProps {
  reports: ScamReport[];
  signedIn: boolean;
  onSignIn: () => void;
  signingIn?: boolean;
  onDeleteReport: (reportId: string) => Promise<void>;
  onStartReport: () => void;
}

const TIMELINE_STEPS: Array<{ key: ReportStatus; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'resolved', label: 'Resolved' },
];

function stepIndex(status: ReportStatus): number {
  return status === 'resolved' ? 2 : status === 'under_review' ? 1 : 0;
}

export function MyReports({
  reports,
  signedIn,
  onSignIn,
  signingIn,
  onDeleteReport,
  onStartReport,
}: MyReportsProps) {
  const [selected, setSelected] = useState<ScamReport | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <AuthGate
        title="Track the status of your reports"
        description="Sign in with your Google account to see whether campus reviewers have reviewed your submissions, check verdict notes, and follow link investigation progress."
        onSignIn={onSignIn}
        signingIn={signingIn}
      />
    );
  }

  async function handleDelete(reportId: string) {
    setDeletingId(reportId);
    try {
      await onDeleteReport(reportId);
      if (selected?.id === reportId) setSelected(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">My Reports</h1>
          <p className="text-sm text-slate-600 mt-1">
            Follow each submission from intake through reviewer triage and final verdict.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartReport}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          New report
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {reports.length === 0 ? (
          <div className="p-10 text-center max-w-md mx-auto">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900 mb-1">You haven’t filed any reports yet</h2>
            <p className="text-sm text-slate-600 mb-5">
              Received a questionable internship offer, fee link, or scholarship form? Run an instant check and send it to reviewers.
            </p>
            <button
              type="button"
              onClick={onStartReport}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-lg transition-colors whitespace-nowrap"
            >
              Report a suspicious message
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {reports.map((rep) => {
              const currentStep = stepIndex(rep.status);
              return (
                <article
                  key={rep.id}
                  onClick={() => setSelected(rep)}
                  className="p-5 sm:p-6 hover:bg-slate-50/75 transition-colors cursor-pointer space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-1">
                        <VerdictText verdict={rep.verdict} />
                        <span aria-hidden="true">·</span>
                        <StatusText status={rep.status} />
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[rep.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDate(rep.createdAt)}</span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-900 truncate">{rep.title}</h2>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                        {rep.domain ? `${rep.domain} — ` : ''}
                        {rep.messageText}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <RiskText level={rep.riskLevel} />
                      {rep.status === 'submitted' && (
                        <button
                          type="button"
                          disabled={deletingId === rep.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(rep.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                          aria-label="Delete submitted report"
                          title="Delete report"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Horizontal Status Tracker */}
                  <div className="grid grid-cols-3 gap-2 pt-1 max-w-md">
                    {TIMELINE_STEPS.map((step, idx) => {
                      const active = idx <= currentStep;
                      return (
                        <div key={step.key} className="space-y-1.5">
                          <div className={`h-1 rounded-full ${active ? 'bg-[#1d4ed8]' : 'bg-slate-200'}`} />
                          <div className={`text-[11px] font-medium ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                            {step.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] overflow-y-auto p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  <VerdictText verdict={selected.verdict} />
                  <span aria-hidden="true">·</span>
                  <StatusText status={selected.status} />
                  <span aria-hidden="true">·</span>
                  <span>{CHANNEL_LABELS[selected.channel]}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900">{selected.title}</h2>
                <div className="text-xs font-mono text-slate-500 tabular-nums">ID: {selected.id}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0"
                aria-label="Close report details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-5 space-y-5">
              {selected.reviewerNote && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <div className="text-xs font-semibold text-slate-700 mb-1">Reviewer Note</div>
                  <p className="text-sm text-slate-800 leading-relaxed">{selected.reviewerNote}</p>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Submitted message</h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                  {selected.messageText || 'No message text provided.'}
                </p>
              </div>

              {selected.rawUrl && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1">Submitted link (defanged)</h3>
                  <div className="font-mono text-xs text-slate-800 break-all">
                    {sanitizeDisplayUrl(selected.rawUrl)}
                  </div>
                </div>
              )}

              {selected.aiSummary && (
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500">AI-assisted analysis summary</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{selected.aiSummary}</p>
                  {selected.aiTactics.length > 0 && (
                    <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                      {selected.aiTactics.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {selected.warningRuleIds.length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">
                    Rule-based warnings ({selected.warningRuleIds.length})
                  </h3>
                  <div className="space-y-2">
                    {selected.warningRuleIds.map((ruleId) => {
                      const r = getRuleById(ruleId);
                      if (!r) return null;
                      return (
                        <div key={ruleId} className="text-xs">
                          <span className="font-semibold text-slate-900">{r.title}: </span>
                          <span className="text-slate-600">{r.explanation}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selected.screenshotUrl && (
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">Uploaded screenshot</h3>
                  <img
                    src={selected.screenshotUrl}
                    alt="Uploaded report screenshot"
                    referrerPolicy="no-referrer"
                    className="max-h-72 rounded-lg border border-slate-200 object-contain bg-slate-50"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
