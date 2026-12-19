import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import type { ReportStatus, RiskLevel, Verdict } from '../types';

export function VerdictText({ verdict }: { verdict: Verdict }) {
  if (verdict === 'scam') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        Confirmed Scam
      </span>
    );
  }
  if (verdict === 'suspicious') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        Suspicious
      </span>
    );
  }
  if (verdict === 'safe') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        Verified Safe
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      Pending Review
    </span>
  );
}

export function RiskText({ level }: { level: RiskLevel }) {
  if (level === 'critical') {
    return <span className="text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">Critical risk</span>;
  }
  if (level === 'high') {
    return <span className="text-xs font-semibold text-red-600 whitespace-nowrap shrink-0">High risk</span>;
  }
  if (level === 'medium') {
    return <span className="text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">Medium risk</span>;
  }
  return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">Low risk</span>;
}

export function StatusText({ status }: { status: ReportStatus }) {
  if (status === 'resolved') {
    return <span className="text-xs font-semibold text-slate-900 whitespace-nowrap shrink-0">Resolved</span>;
  }
  if (status === 'under_review') {
    return <span className="text-xs font-semibold text-[#1d4ed8] whitespace-nowrap shrink-0">Under review</span>;
  }
  return <span className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">Submitted</span>;
}
