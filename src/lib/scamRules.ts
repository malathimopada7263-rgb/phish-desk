import type { RiskLevel, WarningSignalMatch } from '../types';

interface RuleDef {
  id: string;
  title: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
  detect: (ctx: RuleContext) => string | null;
}

interface RuleContext {
  text: string;
  textLower: string;
  url: string;
  urlLower: string;
  domain: string;
  senderLower: string;
}

const URL_SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
  'is.gd',
  'ow.ly',
  'tiny.cc',
  'rebrand.ly',
];

const SUSPICIOUS_TLDS = [
  '.xyz',
  '.top',
  '.click',
  '.loan',
  '.buzz',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.gq',
  '.work',
  '.shop',
  '.icu',
  '.vip',
];

const PERSONAL_EMAIL_DOMAINS = [
  '@gmail.com',
  '@yahoo.com',
  '@outlook.com',
  '@hotmail.com',
  '@proton.me',
  '@protonmail.com',
  '@yandex.com',
];

const BRAND_LOOKALIKE_TERMS = [
  'google',
  'microsoft',
  'amazon',
  'deloitte',
  'accenture',
  'infosys',
  'tcs',
  'university',
  'campus',
  'portal',
  'scholar',
  'tuition',
  'bursar',
  'financialaid',
  'paypal',
  'stripe',
];

export const SCAM_RULES: RuleDef[] = [
  {
    id: 'upfront_fee',
    title: 'Upfront payment or deposit request',
    severity: 'high',
    explanation:
      'Legitimate internships, scholarships, and campus offices never ask students to pay registration, laptop, certificate, or refundable security fees via personal links or instant transfers.',
    detect: ({ textLower }) => {
      const m = textLower.match(
        /(registration fee|security deposit|processing fee|pay\s*(?:₹|\$|rs\.?|inr|usd)\s*\d+|refundable deposit|verification fee|training fee|kit fee|seat booking fee|upi|gpay|phonepe|paytm|zelle|venmo|cash\s*app|wire transfer)/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'credential_harvest',
    title: 'Requests passwords, OTP, or banking details',
    severity: 'high',
    explanation:
      'University IT departments and employers never ask for your password, one-time passcode (OTP), PIN, CVV, or bank credentials over email, chat, or external forms.',
    detect: ({ textLower }) => {
      const m = textLower.match(
        /(otp|one[- ]time password|cvv|netbanking|bank pin|upi pin|debit card|credit card number|social security|ssn|aadhaar|pan card number|verify your password|confirm password|login credentials|re-?enter password)/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'urgency_pressure',
    title: 'Artificial urgency or threat language',
    severity: 'medium',
    explanation:
      'Scammers invent tight deadlines ("within 2 hours", "account suspended tonight") so you click and pay before double-checking with your campus office or peers.',
    detect: ({ textLower }) => {
      const m = textLower.match(
        /(within\s*\d+\s*(?:hours?|hrs?|minutes?|mins?)|act immediately|urgent action|last chance|final notice|account (?:will be |is )?(?:suspended|deactivated|blocked|terminated)|seat expires|limited slots|respond asap|hurry|immediately or)/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'off_platform_chat',
    title: 'Moves conversation to WhatsApp or Telegram',
    severity: 'medium',
    explanation:
      'Fake recruiters and landlords frequently push students off official email onto encrypted messaging apps to avoid campus mail filters and hide their identity.',
    detect: ({ textLower, urlLower }) => {
      const m = `${textLower} ${urlLower}`.match(
        /(whatsapp|wa\.me|telegram|t\.me|signal app|dm on insta|text this number|message hr on)/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'unrealistic_offer',
    title: 'Too-good-to-be-true compensation or guarantee',
    severity: 'high',
    explanation:
      'Promises of guaranteed selection without an interview, remote part-time roles paying far above market rate, or instant scholarship awards are classic recruitment lures.',
    detect: ({ textLower }) => {
      const m = textLower.match(
        /(guaranteed (?:selection|internship|job|scholarship|placement)|no interview|no experience needed|selected directly|earn\s*(?:₹|\$|rs\.?)\s*[\d,]+\s*(?:per|\/|\s)\s*(?:day|week)|work\s*\d+\s*(?:hr|hour)s?\s*a day|100%\s*free laptop|congratulations you have been selected|you won)/i
      );
      return m ? m[0] : null;
    },
  },
  {
    id: 'personal_email_sender',
    title: 'Free personal email used for official notice',
    severity: 'medium',
    explanation:
      'Official recruiters, scholarship boards, and university finance offices send notices from verified company or .edu/.ac domains, not personal Gmail or Yahoo accounts.',
    detect: ({ senderLower, textLower }) => {
      for (const d of PERSONAL_EMAIL_DOMAINS) {
        if (senderLower.includes(d)) return senderLower;
        if (textLower.includes(d) && /(hr|recruit|internship|scholarship|university|bursar|admin|it helpdesk|placement)/i.test(textLower)) {
          return d;
        }
      }
      return null;
    },
  },
  {
    id: 'url_shortener',
    title: 'Shortened link hides the real destination',
    severity: 'medium',
    explanation:
      'Shortened URLs mask the actual website domain, making it impossible to verify whether a link goes to your university portal or a phishing clone before clicking.',
    detect: ({ domain, urlLower }) => {
      const hit = URL_SHORTENERS.find((s) => domain === s || domain.endsWith(`.${s}`) || urlLower.includes(`//${s}/`));
      return hit || null;
    },
  },
  {
    id: 'suspicious_tld',
    title: 'High-risk disposable top-level domain',
    severity: 'high',
    explanation:
      'Scam campaigns commonly register cheap, throwaway domains ending in .xyz, .top, .click, or .tk instead of established .edu, .gov, or .com domains.',
    detect: ({ domain }) => {
      const hit = SUSPICIOUS_TLDS.find((tld) => domain.endsWith(tld));
      return hit ? domain : null;
    },
  },
  {
    id: 'ip_address_url',
    title: 'Link uses a raw IP address instead of a domain',
    severity: 'high',
    explanation:
      'Legitimate universities and employers use verified domain names with HTTPS certificates, never raw numeric IP addresses.',
    detect: ({ domain }) => {
      return /^\d{1,3}(\.\d{1,3}){3}$/.test(domain) ? domain : null;
    },
  },
  {
    id: 'lookalike_domain',
    title: 'Possible brand or university lookalike domain',
    severity: 'high',
    explanation:
      'The domain combines a trusted organization or campus keyword with hyphens or unofficial suffixes — a frequent typosquatting technique used to steal logins.',
    detect: ({ domain }) => {
      if (!domain) return null;
      const officialEdu = domain.endsWith('.edu') || domain.includes('.edu.') || domain.includes('.ac.');
      if (officialEdu) return null;
      const officialExact = new Set([
        'google.com',
        'microsoft.com',
        'amazon.com',
        'deloitte.com',
        'accenture.com',
        'infosys.com',
        'tcs.com',
        'paypal.com',
        'stripe.com',
      ]);
      const parts = domain.split('.');
      const rootDomain = parts.length >= 2 ? parts.slice(-2).join('.') : domain;
      if (officialExact.has(rootDomain)) return null;
      for (const term of BRAND_LOOKALIKE_TERMS) {
        if (domain.includes(term) && (domain.includes('-') || domain.split('.').length >= 3 || SUSPICIOUS_TLDS.some((t) => domain.endsWith(t)) || /-(?:portal|verify|login|pay|offer|careers|aid|fees)/.test(domain))) {
          return domain;
        }
      }
      return null;
    },
  },
  {
    id: 'insecure_http',
    title: 'Unencrypted HTTP link',
    severity: 'low',
    explanation:
      'Connections starting with http:// instead of https:// do not encrypt submitted information. Never enter passwords or payment details on an HTTP page.',
    detect: ({ urlLower }) => {
      return urlLower.startsWith('http://') ? 'http://' : null;
    },
  },
  {
    id: 'at_obfuscation',
    title: 'Obfuscated "@" symbol inside link',
    severity: 'high',
    explanation:
      'Browsers ignore text before an "@" symbol in a URL, allowing scammers to show a trusted university domain at the start while redirecting you elsewhere.',
    detect: ({ urlLower }) => {
      return urlLower.includes('@') && urlLower.startsWith('http') ? urlLower.slice(0, 60) : null;
    },
  },
  {
    id: 'form_link_for_sensitive',
    title: 'Generic public form collecting applications or payments',
    severity: 'medium',
    explanation:
      'While some student clubs use Google Forms, official financial aid portals, payroll onboarding, and corporate hiring portals rarely collect bank details or ID proofs via free form builders.',
    detect: ({ urlLower, textLower }) => {
      if (/(docs\.google\.com\/forms|forms\.gle|typeform\.com|jotform\.com|bit\.ly)/i.test(urlLower)) {
        if (/(fee|payment|bank|account|password|offer letter|aadhaar|ssn|stipend|scholarship|deposit)/i.test(textLower)) {
          return urlLower.slice(0, 60);
        }
      }
      return null;
    },
  },
  {
    id: 'gift_card_crypto',
    title: 'Requests gift cards or cryptocurrency',
    severity: 'high',
    explanation:
      'Gift cards, vouchers, and crypto transfers are irreversible and untraceable. No genuine employer, scholarship body, or university office requests them.',
    detect: ({ textLower }) => {
      const m = textLower.match(/(gift card|apple card|amazon voucher|steam card|bitcoin|usdt|crypto|tether|binance)/i);
      return m ? m[0] : null;
    },
  },
];

const RULES_BY_ID = new Map(SCAM_RULES.map((r) => [r.id, r]));

export function getRuleById(id: string): RuleDef | undefined {
  return RULES_BY_ID.get(id);
}

export function normalizeUrl(raw: string): { normalizedUrl: string; domain: string; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { normalizedUrl: '', domain: '', valid: false };

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!hostname || !hostname.includes('.') && !/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      return { normalizedUrl: '', domain: '', valid: false };
    }

    // Strip common tracking query parameters so duplicate links cluster accurately
    const keepParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const k = key.toLowerCase();
      if (
        k.startsWith('utm_') ||
        k === 'fbclid' ||
        k === 'gclid' ||
        k === 'ref' ||
        k === 'source' ||
        k === 'mc_cid' ||
        k === 'mc_eid'
      ) {
        return;
      }
      keepParams.append(key, value);
    });
    const sortedEntries = Array.from(keepParams.entries()).sort(([a], [b]) => a.localeCompare(b));
    const qs = sortedEntries.length > 0 ? `?${new URLSearchParams(sortedEntries).toString()}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '';
    const normalizedUrl = `${parsed.protocol.toLowerCase()}//${hostname}${pathname}${qs}`.slice(0, 500);
    return {
      normalizedUrl,
      domain: hostname.slice(0, 253),
      valid: true,
    };
  } catch {
    return { normalizedUrl: '', domain: '', valid: false };
  }
}

export function extractFirstUrl(text: string): string {
  const match = text.match(/https?:\/\/[^\s<>)"']+/i);
  if (match) return match[0];
  const bare = text.match(/\b(?:bit\.ly|tinyurl\.com|forms\.gle|t\.me|wa\.me)\/[^\s<>)"']+/i);
  return bare ? `https://${bare[0]}` : '';
}

/**
 * Deterministic safe Firestore document ID for a normalized URL.
 * Always matches ^[a-zA-Z0-9_-]+$ and stays well under 128 chars.
 */
export function computeClusterId(normalizedUrl: string): string {
  if (!normalizedUrl) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalizedUrl.length; i++) {
    const ch = normalizedUrl.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const domainPart = normalizeUrl(normalizedUrl)
    .domain.replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return `lnk-${domainPart || 'site'}-${hex1}${hex2}`;
}

export function analyzeMessageRules(params: {
  messageText: string;
  rawUrl?: string;
  senderHandle?: string;
}): {
  warnings: WarningSignalMatch[];
  riskLevel: RiskLevel;
  normalizedUrl: string;
  domain: string;
  clusterId: string;
} {
  const effectiveUrl = (params.rawUrl || '').trim() || extractFirstUrl(params.messageText || '');
  const { normalizedUrl, domain } = normalizeUrl(effectiveUrl);
  const ctx: RuleContext = {
    text: params.messageText || '',
    textLower: (params.messageText || '').toLowerCase(),
    url: effectiveUrl,
    urlLower: effectiveUrl.toLowerCase(),
    domain,
    senderLower: (params.senderHandle || '').toLowerCase(),
  };

  const warnings: WarningSignalMatch[] = [];
  for (const rule of SCAM_RULES) {
    const evidence = rule.detect(ctx);
    if (evidence) {
      warnings.push({
        id: rule.id,
        title: rule.title,
        severity: rule.severity,
        explanation: rule.explanation,
        evidence: evidence.slice(0, 120),
      });
    }
  }

  let score = 0;
  for (const w of warnings) {
    score += w.severity === 'high' ? 3 : w.severity === 'medium' ? 2 : 1;
  }

  let riskLevel: RiskLevel = 'low';
  if (score >= 7 || warnings.filter((w) => w.severity === 'high').length >= 2) {
    riskLevel = 'critical';
  } else if (score >= 4) {
    riskLevel = 'high';
  } else if (score >= 2) {
    riskLevel = 'medium';
  }

  return {
    warnings: warnings.slice(0, 15),
    riskLevel,
    normalizedUrl,
    domain,
    clusterId: computeClusterId(normalizedUrl),
  };
}
