import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeClusterId, normalizeUrl } from './scamRules';

interface SampleAlertSeed {
  alertId: string;
  title: string;
  category: 'internship' | 'fee' | 'scholarship' | 'account' | 'housing';
  channel: 'email' | 'sms' | 'whatsapp' | 'social' | 'web';
  url: string;
  excerpt: string;
  warningRuleIds: string[];
  riskLevel: 'medium' | 'high' | 'critical';
  verdict: 'scam' | 'suspicious';
  reportCount: number;
  reviewerNote: string;
}

const SAMPLE_ALERTS: SampleAlertSeed[] = [
  {
    alertId: 'alert-seed-intern-deloitte',
    title: 'Fake Deloitte Remote Internship Charging ₹950 Deposit',
    category: 'internship',
    channel: 'whatsapp',
    url: 'https://deloitte-intern-offer.xyz/apply',
    excerpt:
      'WhatsApp messages promise direct selection for a ₹22,000/week remote internship with no interview and request a refundable laptop courier fee via UPI within 2 hours.',
    warningRuleIds: ['upfront_fee', 'urgency_pressure', 'off_platform_chat', 'unrealistic_offer', 'suspicious_tld', 'lookalike_domain'],
    riskLevel: 'critical',
    verdict: 'scam',
    reportCount: 14,
    reviewerNote:
      'Confirmed phishing campaign. Domain registered recently using a .xyz TLD and not affiliated with Deloitte. Do not pay any deposit or share student IDs.',
  },
  {
    alertId: 'alert-seed-fee-hallticket',
    title: 'SMS Impersonating Exam Office Over Pending Late Fee',
    category: 'fee',
    channel: 'sms',
    url: 'http://uni-bursar-pay.click/clearance',
    excerpt:
      'Text alert claims your semester hall ticket will be suspended tonight unless a ₹1,450 late fee is paid through an external unencrypted checkout page.',
    warningRuleIds: ['upfront_fee', 'urgency_pressure', 'insecure_http', 'suspicious_tld', 'lookalike_domain'],
    riskLevel: 'critical',
    verdict: 'scam',
    reportCount: 9,
    reviewerNote:
      'Verified with the Registrar & Bursar Office: no SMS payment links are issued for hall tickets. Check fee status exclusively inside the official student portal.',
  },
  {
    alertId: 'alert-seed-scholarship-kyc',
    title: 'National Merit Scholarship Asking for CVV and OTP',
    category: 'scholarship',
    channel: 'email',
    url: 'https://forms.gle/merit-kyc-release',
    excerpt:
      'Email from a personal Gmail account claims you won a ₹45,000 grant and directs you to a form asking for bank account details, card CVV, and an incoming OTP.',
    warningRuleIds: ['credential_harvest', 'personal_email_sender', 'unrealistic_offer', 'form_link_for_sensitive'],
    riskLevel: 'critical',
    verdict: 'scam',
    reportCount: 11,
    reviewerNote:
      'Credential harvesting attempt. No grant body asks for CVV or OTP codes to deposit funds. Block sender and alert IT immediately if you submitted details.',
  },
  {
    alertId: 'alert-seed-sso-quota',
    title: 'Campus Webmail Storage Quota Phishing Page',
    category: 'account',
    channel: 'email',
    url: 'https://campus-portal-verify.top/sso',
    excerpt:
      'Fake IT desk email warns that incoming professor emails will bounce in 3 hours unless you sign into a lookalike login page to expand storage quota.',
    warningRuleIds: ['urgency_pressure', 'suspicious_tld', 'lookalike_domain', 'credential_harvest'],
    riskLevel: 'high',
    verdict: 'scam',
    reportCount: 7,
    reviewerNote:
      'Confirmed credential-stealing clone page. Reset your campus password and review MFA devices if you clicked and entered your login.',
  },
  {
    alertId: 'alert-seed-housing-token',
    title: 'Unverified Off-Campus Studio Requesting Advance Token',
    category: 'housing',
    channel: 'social',
    url: 'https://bit.ly/northgate-studio-token',
    excerpt:
      'Social media listing offers a furnished studio near campus for half typical rent and pressures students on Telegram to send a holding token before any tour.',
    warningRuleIds: ['upfront_fee', 'off_platform_chat', 'url_shortener', 'urgency_pressure'],
    riskLevel: 'high',
    verdict: 'suspicious',
    reportCount: 4,
    reviewerNote:
      'Multiple students reported the owner refuses video or in-person tours prior to deposit. Treat as high risk and never wire funds before viewing.',
  },
];

export async function seedSampleCampusData(adminUid: string, adminName: string): Promise<number> {
  try {
    const batch = writeBatch(db);

    for (const item of SAMPLE_ALERTS) {
      const { normalizedUrl, domain } = normalizeUrl(item.url);
      const clusterId = computeClusterId(normalizedUrl);

      batch.set(doc(db, 'linkClusters', clusterId), {
        clusterId,
        normalizedUrl,
        domain,
        lastCategory: item.category,
        latestTitle: item.title,
        reportCount: item.reportCount,
        verdict: item.verdict,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'publicAlerts', item.alertId), {
        alertId: item.alertId,
        title: item.title,
        category: item.category,
        channel: item.channel,
        domain,
        sanitizedUrl: item.url,
        clusterId,
        excerpt: item.excerpt,
        warningRuleIds: item.warningRuleIds,
        riskLevel: item.riskLevel,
        verdict: item.verdict,
        reportCount: item.reportCount,
        reviewerNote: item.reviewerNote,
        screenshotUrl: '',
        sourceReportId: '',
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Also add 2 sample pending reports in the Review Queue for immediate triage walkthrough
    const pendingUrl = 'https://career-fasttrack-intern.xyz/register';
    const pendingNorm = normalizeUrl(pendingUrl);
    const pendingClusterId = computeClusterId(pendingNorm.normalizedUrl);

    batch.set(doc(db, 'linkClusters', pendingClusterId), {
      clusterId: pendingClusterId,
      normalizedUrl: pendingNorm.normalizedUrl,
      domain: pendingNorm.domain,
      lastCategory: 'internship',
      latestTitle: 'FastTrack AI Summer Cohort Registration Fee',
      reportCount: 2,
      verdict: 'pending',
      isPublic: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'reports', 'rep-seed-pending-1'), {
      reporterId: adminUid,
      reporterName: adminName || 'Campus Reviewer',
      title: 'FastTrack AI Summer Cohort Registration Fee',
      category: 'internship',
      channel: 'whatsapp',
      senderHandle: 'campus-leads@gmail.com',
      messageText:
        'Congratulations you have been selected for our 4-week AI internship with guaranteed placement letter! Pay ₹499 registration fee within 24 hours on https://career-fasttrack-intern.xyz/register and join our Telegram group.',
      rawUrl: pendingUrl,
      normalizedUrl: pendingNorm.normalizedUrl,
      domain: pendingNorm.domain,
      clusterId: pendingClusterId,
      screenshotUrl: '',
      warningRuleIds: ['upfront_fee', 'urgency_pressure', 'off_platform_chat', 'unrealistic_offer', 'personal_email_sender', 'suspicious_tld'],
      warningCount: 6,
      riskLevel: 'critical',
      aiSummary: '',
      aiVerdict: '',
      aiRiskLevel: '',
      aiTactics: [],
      aiActions: [],
      status: 'submitted',
      verdict: 'pending',
      reviewerNote: '',
      reviewedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return SAMPLE_ALERTS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicAlerts');
  }
}
