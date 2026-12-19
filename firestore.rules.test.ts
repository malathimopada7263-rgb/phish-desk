/**
 * PhishDesk Firestore Rules Security Test Spec (Dirty Dozen Verification)
 * Documents expected PERMISSION_DENIED outcomes for adversarial payloads.
 */

export const DIRTY_DOZEN_EXPECTATIONS = [
  { name: 'Identity spoofing on report create', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Self-assigned verdict on report create', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on report create', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Student reviewing own report', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user report read', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email spoofing admin check', collection: 'publicAlerts', expected: 'PERMISSION_DENIED' },
  { name: 'Student publishing public alert', collection: 'publicAlerts', expected: 'PERMISSION_DENIED' },
  { name: 'Cluster count jump manipulation', collection: 'linkClusters', expected: 'PERMISSION_DENIED' },
  { name: 'Cluster verdict hijack on create', collection: 'linkClusters', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized messageText/warningRuleIds poisoning', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Forged client timestamp', collection: 'reports', expected: 'PERMISSION_DENIED' },
  { name: 'Malformed document ID poisoning', collection: 'reports', expected: 'PERMISSION_DENIED' },
] as const;
