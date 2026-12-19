import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ImagePlus,
  Link2,
  Loader2,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, generateSafeId, handleFirestoreError, OperationType } from '../lib/firebase';
import { analyzeMessageRules } from '../lib/scamRules';
import {
  CATEGORY_LABELS,
  CHANNEL_LABELS,
  type AiAnalysisResult,
  type LinkCluster,
  type MessageChannel,
  type ScamCategory,
} from '../types';
import { RiskText, VerdictText } from './VerdictText';

interface SubmitReportProps {
  user: { uid: string; displayName: string | null; email: string | null; emailVerified: boolean } | null;
  onSignIn: () => void;
  onSubmitted: (reportId: string) => void;
}

const EXAMPLE_MESSAGES: Array<{
  label: string;
  title: string;
  category: ScamCategory;
  channel: MessageChannel;
  senderHandle: string;
  rawUrl: string;
  messageText: string;
}> = [
  {
    label: 'Fake internship',
    title: 'Remote Google Cloud Intern — ₹800 Registration Fee',
    category: 'internship',
    channel: 'whatsapp',
    senderHandle: 'hr.campus.offers@gmail.com',
    rawUrl: 'https://google-intern-verify.xyz/apply?utm_source=wa',
    messageText:
      'Congratulations! You have been selected directly with no interview for our remote internship paying ₹18,000 per week. Limited slots remaining — pay a refundable ₹800 registration fee via UPI within 2 hours and text our HR on WhatsApp.',
  },
  {
    label: 'Tuition fee SMS',
    title: 'Urgent Exam Hall Ticket Fee Hold Notice',
    category: 'fee',
    channel: 'sms',
    senderHandle: 'UNI-ACCOUNTS',
    rawUrl: 'http://bit.ly/exam-fee-clearance',
    messageText:
      'Final notice: Your account will be suspended tonight if the pending ₹1,450 tuition late fee is not cleared within 3 hours. Pay immediately using this link.',
  },
  {
    label: 'Scholarship OTP',
    title: 'National Merit Scholarship Bank Verification',
    category: 'scholarship',
    channel: 'email',
    senderHandle: 'scholarship.disbursement@yahoo.com',
    rawUrl: 'https://forms.gle/merit-otp-verify',
    messageText:
      'You won a ₹45,000 merit scholarship grant. Submit your bank account number, debit card CVV, and OTP immediately to unlock direct disbursement.',
  },
];

export function SubmitReport({ user, onSignIn, onSubmitted }: SubmitReportProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ScamCategory>('internship');
  const [channel, setChannel] = useState<MessageChannel>('whatsapp');
  const [senderHandle, setSenderHandle] = useState('');
  const [rawUrl, setRawUrl] = useState('');
  const [messageText, setMessageText] = useState('');

  // Screenshot upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  // Cluster lookup state
  const [existingCluster, setExistingCluster] = useState<LinkCluster | null>(null);
  const [checkingCluster, setCheckingCluster] = useState(false);

  // AI analysis state
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successId, setSuccessId] = useState('');

  // Deterministic live rule-based analysis
  const ruleAnalysis = useMemo(
    () =>
      analyzeMessageRules({
        messageText,
        rawUrl,
        senderHandle,
      }),
    [messageText, rawUrl, senderHandle]
  );

  // Live duplicate-link cluster lookup when signed in and URL changes (debounced)
  useEffect(() => {
    const cid = ruleAnalysis.clusterId;
    if (!cid || !user) {
      setExistingCluster(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setCheckingCluster(true);
      try {
        const snap = await getDoc(doc(db, 'linkClusters', cid));
        if (snap.exists()) {
          setExistingCluster(snap.data() as LinkCluster);
        } else {
          setExistingCluster(null);
        }
      } catch {
        setExistingCluster(null);
      } finally {
        setCheckingCluster(false);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [ruleAnalysis.clusterId, user]);

  function loadExample(ex: (typeof EXAMPLE_MESSAGES)[number]) {
    setTitle(ex.title);
    setCategory(ex.category);
    setChannel(ex.channel);
    setSenderHandle(ex.senderHandle);
    setRawUrl(ex.rawUrl);
    setMessageText(ex.messageText);
    setAiResult(null);
    setAiError('');
    setFormError('');
    setSuccessId('');
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFormError('Please select a PNG, JPEG, or WebP screenshot.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFormError('Screenshot must be smaller than 4 MB.');
      return;
    }
    setFormError('');
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      setScreenshotDataUrl(dataUrl);
      setScreenshotName(file.name);

      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Screenshot upload failed.');
      }
      setScreenshotUrl(json.url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not upload screenshot.');
      setScreenshotDataUrl('');
      setScreenshotUrl('');
      setScreenshotName('');
    } finally {
      setUploadingImage(false);
    }
  }

  function clearScreenshot() {
    setScreenshotDataUrl('');
    setScreenshotUrl('');
    setScreenshotName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function runAiAnalysis() {
    setAiError('');
    setAiResult(null);
    if (!messageText.trim() && !rawUrl.trim() && !screenshotDataUrl) {
      setAiError('Paste a message, enter a URL, or attach a screenshot first.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText,
          url: rawUrl,
          senderHandle,
          category: CATEGORY_LABELS[category],
          channel: CHANNEL_LABELS[channel],
          screenshotDataUrl: screenshotDataUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'AI analysis failed.');
      }
      setAiResult(json as AiAnalysisResult);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSuccessId('');

    if (!user) {
      onSignIn();
      return;
    }
    if (!user.emailVerified) {
      setFormError('Your Google account email must be verified before submitting reports.');
      return;
    }
    const cleanTitle = title.trim().slice(0, 140);
    if (cleanTitle.length < 4) {
      setFormError('Please provide a short title (at least 4 characters).');
      return;
    }
    if (!messageText.trim() && !rawUrl.trim() && !screenshotUrl) {
      setFormError('Provide message text, a suspicious link, or an uploaded screenshot.');
      return;
    }

    setSubmitting(true);
    const reportId = generateSafeId('rep');
    const cleanUrl = rawUrl.trim().slice(0, 500);
    const cleanMessage = messageText.trim().slice(0, 5000);
    const cleanSender = senderHandle.trim().slice(0, 200);
    const cleanClusterId = ruleAnalysis.clusterId;
    const ruleIds = ruleAnalysis.warnings.map((w) => w.id).slice(0, 15);

    try {
      const batch = writeBatch(db);

      // Atomically create or increment the grouped link cluster if a valid URL was found
      if (cleanClusterId && ruleAnalysis.normalizedUrl && ruleAnalysis.domain) {
        const clusterRef = doc(db, 'linkClusters', cleanClusterId);
        const clusterSnap = await getDoc(clusterRef);
        if (clusterSnap.exists()) {
          batch.update(clusterRef, {
            reportCount: increment(1),
            lastCategory: category,
            latestTitle: cleanTitle,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(clusterRef, {
            clusterId: cleanClusterId,
            normalizedUrl: ruleAnalysis.normalizedUrl.slice(0, 500),
            domain: ruleAnalysis.domain.slice(0, 253),
            lastCategory: category,
            latestTitle: cleanTitle,
            reportCount: 1,
            verdict: 'pending',
            isPublic: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.set(doc(db, 'reports', reportId), {
        reporterId: user.uid,
        reporterName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 100),
        title: cleanTitle,
        category,
        channel,
        senderHandle: cleanSender,
        messageText: cleanMessage,
        rawUrl: cleanUrl,
        normalizedUrl: ruleAnalysis.normalizedUrl.slice(0, 500),
        domain: ruleAnalysis.domain.slice(0, 253),
        clusterId: cleanClusterId,
        screenshotUrl: screenshotUrl.slice(0, 500),
        warningRuleIds: ruleIds,
        warningCount: ruleIds.length,
        riskLevel: ruleAnalysis.riskLevel,
        aiSummary: aiResult?.summary.slice(0, 1200) || '',
        aiVerdict: aiResult?.suggestedVerdict || '',
        aiRiskLevel: aiResult?.riskLevel || '',
        aiTactics: aiResult?.tacticsDetected.slice(0, 6) || [],
        aiActions: aiResult?.recommendedActions.slice(0, 4) || [],
        status: 'submitted',
        verdict: 'pending',
        reviewerNote: '',
        reviewedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setSuccessId(reportId);
      setTitle('');
      setSenderHandle('');
      setRawUrl('');
      setMessageText('');
      clearScreenshot();
      setAiResult(null);
      setExistingCluster(null);
      onSubmitted(reportId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reports/${reportId}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Report a Suspicious Message</h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Paste a message, link, or screenshot to inspect automated warning signs right away, run optional AI analysis, and notify campus reviewers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 mr-1">Try sample:</span>
          {EXAMPLE_MESSAGES.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => loadExample(ex)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <label htmlFor="report-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Short summary title
            </label>
            <input
              id="report-title"
              type="text"
              required
              minLength={4}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., WhatsApp internship asking ₹950 laptop deposit"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="report-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ScamCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-channel" className="block text-xs font-medium text-slate-700 mb-1.5">
                Where you received it
              </label>
              <select
                id="report-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as MessageChannel)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
              >
                {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="report-sender" className="block text-xs font-medium text-slate-700 mb-1.5">
                Sender email, number, or handle
              </label>
              <input
                id="report-sender"
                type="text"
                maxLength={200}
                value={senderHandle}
                onChange={(e) => setSenderHandle(e.target.value)}
                placeholder="hr.offers@gmail.com or +91..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
              />
            </div>

            <div>
              <label htmlFor="report-url" className="block text-xs font-medium text-slate-700 mb-1.5">
                Suspicious link (optional)
              </label>
              <input
                id="report-url"
                type="text"
                maxLength={500}
                value={rawUrl}
                onChange={(e) => setRawUrl(e.target.value)}
                placeholder="https://example-offer.xyz/apply"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8]"
              />
            </div>
          </div>

          {/* Live Duplicate Cluster Match Alert */}
          {(checkingCluster || existingCluster) && (
            <div className="flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <Link2 className="w-4 h-4 text-[#1d4ed8] shrink-0 mt-0.5" />
              {checkingCluster ? (
                <span className="text-slate-600">Checking whether this link has already been reported on campus...</span>
              ) : existingCluster ? (
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 tabular-nums">
                      Already reported {existingCluster.reportCount}{' '}
                      {existingCluster.reportCount === 1 ? 'time' : 'times'} on campus
                    </span>
                    <span aria-hidden="true">·</span>
                    <VerdictText verdict={existingCluster.verdict} />
                  </div>
                  <p className="text-slate-600">
                    Submitting will automatically group your report with <span className="font-mono">{existingCluster.domain}</span>.
                  </p>
                </div>
              ) : null}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="report-message" className="block text-xs font-medium text-slate-700">
                Message text
              </label>
              <span className="text-xs text-slate-400 tabular-nums">{messageText.length} / 5000</span>
            </div>
            <textarea
              id="report-message"
              rows={6}
              maxLength={5000}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Paste the exact email, SMS, or WhatsApp text here. Avoid pasting your own passwords or personal bank numbers."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1d4ed8]/25 focus:border-[#1d4ed8] leading-relaxed"
            />
          </div>

          {/* Screenshot Upload */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="block text-xs font-medium text-slate-700">Screenshot evidence (optional)</span>
              <span className="text-xs text-slate-400">PNG, JPG, or WebP up to 4 MB</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
              className="hidden"
            />
            {screenshotDataUrl ? (
              <div className="flex items-center gap-4 p-3 border border-slate-200 rounded-lg bg-slate-50">
                <img
                  src={screenshotDataUrl}
                  alt="Preview of uploaded screenshot"
                  className="w-16 h-16 object-cover rounded-md border border-slate-200 shrink-0 bg-white"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-900 truncate">{screenshotName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {uploadingImage ? 'Uploading screenshot...' : screenshotUrl ? 'Ready for report & AI scan' : 'Preview loaded'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearScreenshot}
                  className="p-2 text-slate-500 hover:text-red-700 rounded-lg hover:bg-red-50"
                  aria-label="Remove screenshot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-5 px-4 border border-dashed border-slate-300 rounded-lg text-center hover:border-[#1d4ed8] hover:bg-slate-50/70 transition-colors flex flex-col items-center gap-1.5"
              >
                <ImagePlus className="w-5 h-5 text-slate-400" />
                <span className="text-xs font-medium text-slate-700">Attach screenshot of the message or website</span>
                <span className="text-[11px] text-slate-500">AI analysis can read text directly from your screenshot</span>
              </button>
            )}
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {successId && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Report submitted cleanly (<span className="font-mono">{successId}</span>). Track its status anytime in My Reports.
              </span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={aiLoading}
              onClick={runAiAnalysis}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
              {aiLoading ? 'Analyzing...' : 'Run AI analysis'}
            </button>

            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1d4ed8] hover:bg-[#1e40af] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting...' : user ? 'Submit report' : 'Sign in & submit'}
            </button>
          </div>
        </form>

        {/* Right: Instant Rule-Based Analysis + AI Result */}
        <div className="xl:col-span-5 space-y-5">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Rule-based warning signs</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Instant deterministic checks across 14 campus scam indicators.
                </p>
              </div>
              <RiskText level={ruleAnalysis.riskLevel} />
            </div>

            {ruleAnalysis.domain && (
              <div className="flex items-center justify-between gap-2 text-xs py-2 border-b border-slate-100">
                <span className="text-slate-500">Detected domain</span>
                <span className="font-mono font-medium text-slate-900 truncate max-w-[230px]">
                  {ruleAnalysis.domain}
                </span>
              </div>
            )}

            {ruleAnalysis.warnings.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                <p className="font-medium text-slate-700">No common rule-based red flags matched yet</p>
                <p>Paste a full message or URL to check for urgency, fee requests, lookalike domains, and OTP traps.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {ruleAnalysis.warnings.map((w) => (
                  <div key={w.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{w.title}</span>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          w.severity === 'high'
                            ? 'text-red-700'
                            : w.severity === 'medium'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {w.severity === 'high' ? 'High' : w.severity === 'medium' ? 'Medium' : 'Low'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{w.explanation}</p>
                    <p className="text-xs font-mono text-slate-500 pt-0.5 truncate">Matched: “{w.evidence}”</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI-Assisted Analysis Panel */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">AI-assisted review</h2>
                <p className="text-xs text-slate-500 mt-0.5">Contextual inspection of text, links, and attached screenshots.</p>
              </div>
              {aiResult && <VerdictText verdict={aiResult.suggestedVerdict} />}
            </div>

            {aiError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {aiError}
              </div>
            )}

            {aiLoading ? (
              <div className="py-6 flex flex-col items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#1d4ed8]" />
                <span>Inspecting message context and phishing tactics...</span>
              </div>
            ) : aiResult ? (
              <div className="space-y-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Assessment</span>
                    <RiskText level={aiResult.riskLevel} />
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{aiResult.summary}</p>
                </div>

                {aiResult.tacticsDetected.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-700 mb-1.5">Manipulation tactics observed</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 leading-relaxed">
                      {aiResult.tacticsDetected.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiResult.extractedUrls.length > 0 && (
                  <div>
                    <div className="font-semibold text-slate-700 mb-1.5">Extracted URLs</div>
                    <div className="space-y-1">
                      {aiResult.extractedUrls.map((u, i) => (
                        <div key={i} className="font-mono text-red-700 break-all">
                          {u.replace(/^https?:\/\//i, (m) => m.replace('http', 'hxxp'))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {aiResult.recommendedActions.length > 0 && (
                  <div className="border-t border-slate-200 pt-3">
                    <div className="font-semibold text-slate-700 mb-1.5">Recommended next steps</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                      {aiResult.recommendedActions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {aiResult.extractedTextExcerpt && (
                  <div className="border-t border-slate-200 pt-3">
                    <div className="font-semibold text-slate-700 mb-1">Read from screenshot</div>
                    <p className="text-slate-600 italic leading-relaxed">{aiResult.extractedTextExcerpt}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-4 text-xs text-slate-500 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Click <strong className="font-medium text-slate-700">Run AI analysis</strong> to get a deeper explanation of subtle social engineering cues or read text directly inside an uploaded screenshot.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
