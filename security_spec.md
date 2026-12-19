# PhishDesk Security Specification

## 1. Data Invariants
1. A `ScamReport` can only be created by a signed-in, email-verified user whose `request.auth.uid` strictly matches `reporterId`.
2. Initial `ScamReport` records must start with `status: 'submitted'`, `verdict: 'pending'`, `reviewerNote: ''`, and `reviewedByUid: ''`.
3. Only a verified reviewer/admin (`malathimopada7263@gmail.com` with `email_verified == true` or listed in `/admins/{uid}`) may transition report `status`, `verdict`, `reviewerNote`, or `reviewedByUid`, and may never rewrite `reporterId` or `createdAt`.
4. `PublicAlert` documents contain zero reporter PII (`reporterId` / email excluded) and may only be created, updated, or deleted by verified admins. Public users may only read alerts where `isPublished == true`.
5. `LinkCluster` documents contain zero reporter PII. Students may create a cluster only with `reportCount == 1`, `verdict == 'pending'`, and `isPublic == false`, or increment `reportCount` by strictly `+1` while leaving `normalizedUrl`, `domain`, `verdict`, and `isPublic` immutable. Only admins may set `verdict` or `isPublic`.
6. Every timestamp (`createdAt`, `updatedAt`) is strictly enforced to equal `request.time`.
7. Document IDs are hardened against poisoning via `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` chars.
8. Every string and array enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Report Create**: Student A creates `/reports/r1` with `reporterId: 'studentB'`. -> MUST return `PERMISSION_DENIED`.
2. **Self-Assigned Verdict on Report Create**: Student creates `/reports/r2` with `verdict: 'scam'` and `status: 'resolved'`. -> MUST return `PERMISSION_DENIED`.
3. **Shadow Field Injection on Report Create**: Student creates `/reports/r3` with extra ghost field `isVerified: true`. -> MUST return `PERMISSION_DENIED`.
4. **Student Reviewing Own Report**: Student updates `/reports/r1` changing `verdict` to `'safe'`. -> MUST return `PERMISSION_DENIED`.
5. **Cross-User Report Read**: Student B executes `get` or unscoped `list` on Student A's `/reports`. -> MUST return `PERMISSION_DENIED`.
6. **Email Spoofing Admin Check**: Unverified token (`email_verified: false`) with email `malathimopada7263@gmail.com` writes to `/publicAlerts/a1`. -> MUST return `PERMISSION_DENIED`.
7. **Unverified Alert Publishing**: Regular student creates `/publicAlerts/fake-alert` with `isPublished: true`. -> MUST return `PERMISSION_DENIED`.
8. **Cluster Count Manipulation**: Student updates `/linkClusters/c1` jumping `reportCount` from `1` to `99`. -> MUST return `PERMISSION_DENIED`.
9. **Cluster Verdict Hijack**: Student creates `/linkClusters/c2` with `isPublic: true` and `verdict: 'scam'`. -> MUST return `PERMISSION_DENIED`.
10. **Value Poisoning on Array/String**: Student sends `messageText` of length `6000` (> 5000) or `warningRuleIds` with 20 elements (> 15). -> MUST return `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Student creates `/reports/r4` with a backdated client timestamp instead of `request.time`. -> MUST return `PERMISSION_DENIED`.
12. **ID Poisoning**: Student writes to `/reports/bad..$id!!` or 200-char ID. -> MUST return `PERMISSION_DENIED`.
