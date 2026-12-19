import type { FinalVerdict, ScamCategory, MessageChannel } from '../types';

export interface QuizQuestion {
  id: string;
  category: ScamCategory;
  channel: MessageChannel;
  sender: string;
  subject: string;
  body: string;
  link?: string;
  correctAnswer: FinalVerdict;
  redFlags: string[];
  explanation: string;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    category: 'internship',
    channel: 'whatsapp',
    sender: 'HR Priya · +91 98XXX 41209',
    subject: 'Shortlisted: Remote Data Analyst Intern (₹22,000/wk)',
    body: 'Congratulations! You have been selected directly without an interview for a 6-week work-from-home internship at Deloitte India. Only 4 seats remain today. Pay a refundable ₹950 laptop courier & verification deposit via UPI within 2 hours to confirm your offer letter.',
    link: 'https://deloitte-intern-offer.xyz/confirm',
    correctAnswer: 'scam',
    redFlags: [
      'Direct selection without any interview',
      'Refundable ₹950 upfront deposit via UPI',
      'Extreme 2-hour urgency and seat scarcity',
      'Unofficial .xyz lookalike domain instead of deloitte.com',
    ],
    explanation:
      'Legitimate companies never charge upfront fees for internships or laptop shipping, never recruit strictly over WhatsApp without an interview, and never use .xyz domains.',
  },
  {
    id: 'q2',
    category: 'fee',
    channel: 'sms',
    sender: 'CAMPUS-FEES',
    subject: 'URGENT: Semester Exam Hall Ticket Hold',
    body: 'Final notice: Your semester tuition clearance shows pending late fee of ₹1,450. Failure to pay before 6:00 PM tonight will suspend your hall ticket. Clear immediately here:',
    link: 'http://bit.ly/uni-fee-clear-2026',
    correctAnswer: 'scam',
    redFlags: [
      'Unencrypted http:// link behind a bit.ly shortener',
      'Threatens immediate hall ticket suspension tonight',
      'Pressures payment without referencing your student portal or invoice ID',
    ],
    explanation:
      'Universities send fee reminders directly inside your official student ERP/LMS portal and never require urgent payments through shortened HTTP links in SMS messages.',
  },
  {
    id: 'q3',
    category: 'scholarship',
    channel: 'email',
    sender: 'national.grant.desk@gmail.com',
    subject: 'Approved: ₹45,000 Merit Scholarship Disbursement',
    body: 'Dear Student, your application for the National Merit Grant has been approved. Please submit your bank account number, debit card CVV, and the OTP sent to your phone on the verification form below so we can release your funds today.',
    link: 'https://forms.gle/merit-kyc-release',
    correctAnswer: 'scam',
    redFlags: [
      'Personal @gmail.com sender impersonating a grant board',
      'Requests CVV and OTP — never needed to receive money',
      'Uses a generic Google Form to collect banking details',
    ],
    explanation:
      'To disburse a scholarship, agencies never need your CVV, PIN, or OTP. Sharing an OTP lets attackers drain your account or take over your banking access.',
  },
  {
    id: 'q4',
    category: 'account',
    channel: 'email',
    sender: 'it-desk@university-portal-verify.top',
    subject: 'Mailbox Quota Exceeded — Action Required',
    body: 'Your campus email storage is 99% full and incoming emails from professors will bounce in 3 hours. Log in below to expand your quota free of charge.',
    link: 'https://university-portal-verify.top/webmail-login',
    correctAnswer: 'scam',
    redFlags: [
      'Disposable .top domain instead of your real campus .edu/.ac domain',
      'Hyphenated lookalike subdomain mimicking IT helpdesk',
      '3-hour countdown threat to force a quick login',
    ],
    explanation:
      'Check the exact domain after the "@" symbol and before the first "/". Lookalike domains ending in .top are designed purely to capture your campus SSO password.',
  },
  {
    id: 'q5',
    category: 'housing',
    channel: 'social',
    sender: '@campus_flat_deals',
    subject: 'Single room 5 mins from campus — half rent!',
    body: 'Leaving town urgently for an exchange program. Furnished studio near North Gate for way below normal rent. Three other students are ready to book—DM me on Telegram @studio_key_now to pay a refundable holding token before viewing.',
    correctAnswer: 'suspicious',
    redFlags: [
      'Far-below-market rent paired with urgent departure story',
      'Asks to move to Telegram',
      'Requests a holding token before you have inspected the apartment',
    ],
    explanation:
      'While some genuine sublets are advertised on social media, paying a holding fee before seeing the room in person and signing a verified lease is a textbook student housing scam. Treat this as highly suspicious and verify in person.',
  },
  {
    id: 'q6',
    category: 'internship',
    channel: 'email',
    sender: 'careers@university.edu',
    subject: 'Spring Engineering Career Fair — RSVP Open',
    body: 'Hi students, registration is now open for the annual Spring Engineering Career Fair on March 18 in Hall B. Bring printed resumes and your student ID. View the employer list and reserve a time slot directly through your campus Handshake dashboard after logging in normally.',
    correctAnswer: 'safe',
    redFlags: [],
    explanation:
      'This email uses an official .edu domain, asks for zero payment or sensitive credentials, contains no shortened phishing link, and directs you to log in normally through the official campus portal.',
  },
];
