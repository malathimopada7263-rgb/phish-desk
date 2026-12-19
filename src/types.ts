export type ScamCategory = 'internship' | 'fee' | 'scholarship' | 'account' | 'housing' | 'other';
export type MessageChannel = 'email' | 'sms' | 'whatsapp' | 'social' | 'web';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type Verdict = 'pending' | 'safe' | 'suspicious' | 'scam';
export type FinalVerdict = 'safe' | 'suspicious' | 'scam';
export type ReportStatus = 'submitted' | 'under_review' | 'resolved';

export type NavSection =
  | 'alerts'
  | 'submit'
  | 'my-reports'
  | 'clusters'
  | 'trends'
  | 'quiz'
  | 'review';

export interface WarningSignalMatch {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
  evidence: string;
}

export interface AiAnalysisResult {
  riskLevel: RiskLevel;
  suggestedVerdict: FinalVerdict;
  summary: string;
  tacticsDetected: string[];
  extractedUrls: string[];
  recommendedActions: string[];
  extractedTextExcerpt: string;
}

export interface TimestampLike {
  toDate?: () => Date;
  seconds?: number;
}

export interface ScamReport {
  id: string;
  reporterId: string;
  reporterName: string;
  title: string;
  category: ScamCategory;
  channel: MessageChannel;
  senderHandle: string;
  messageText: string;
  rawUrl: string;
  normalizedUrl: string;
  domain: string;
  clusterId: string;
  screenshotUrl: string;
  warningRuleIds: string[];
  warningCount: number;
  riskLevel: RiskLevel;
  aiSummary: string;
  aiVerdict: FinalVerdict | '';
  aiRiskLevel: RiskLevel | '';
  aiTactics: string[];
  aiActions: string[];
  status: ReportStatus;
  verdict: Verdict;
  reviewerNote: string;
  reviewedByUid: string;
  createdAt: TimestampLike | null;
  updatedAt: TimestampLike | null;
}

export interface LinkCluster {
  clusterId: string;
  normalizedUrl: string;
  domain: string;
  lastCategory: ScamCategory;
  latestTitle: string;
  reportCount: number;
  verdict: Verdict;
  isPublic: boolean;
  createdAt: TimestampLike | null;
  updatedAt: TimestampLike | null;
}

export interface PublicAlert {
  alertId: string;
  title: string;
  category: ScamCategory;
  channel: MessageChannel;
  domain: string;
  sanitizedUrl: string;
  clusterId: string;
  excerpt: string;
  warningRuleIds: string[];
  riskLevel: RiskLevel;
  verdict: FinalVerdict;
  reportCount: number;
  reviewerNote: string;
  screenshotUrl: string;
  sourceReportId: string;
  isPublished: boolean;
  createdAt: TimestampLike | null;
  updatedAt: TimestampLike | null;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  score: number;
  total: number;
  createdAt: TimestampLike | null;
}

export const CATEGORY_LABELS: Record<ScamCategory, string> = {
  internship: 'Internship',
  fee: 'Tuition & Fee',
  scholarship: 'Scholarship',
  account: 'Account & IT',
  housing: 'Housing',
  other: 'Other',
};

export const CHANNEL_LABELS: Record<MessageChannel, string> = {
  email: 'Email',
  sms: 'SMS',
  whatsapp: 'WhatsApp / Telegram',
  social: 'Social Media',
  web: 'Web Link',
};

export function formatDate(ts: TimestampLike | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
    if (!date || Number.isNaN(date.getTime())) return 'Recent';
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return 'Recent';
  }
}

export function formatDateShort(ts: TimestampLike | null | undefined): string {
  if (!ts) return 'Today';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : null;
    if (!date || Number.isNaN(date.getTime())) return 'Recent';
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
  } catch {
    return 'Recent';
  }
}

export function sanitizeDisplayUrl(raw: string): string {
  if (!raw) return '';
  return raw.replace(/^https?:\/\//i, (m) => m.toLowerCase().replace('http', 'hxxp')).trim();
}
