# Security Specification: Foundry by IVO

## 1. Data Invariants
1. **Course & Cohort Integrity**: Only verified admins may create, update, or delete `courses`, `cohorts`, or `cohortPrivate` documents. Public reads on `courses` require `published == true` and on `cohorts` require `isPublic == true`.
2. **Private Cohort Access**: `cohortPrivate/{cohortId}` (holding WhatsApp/Discord links and live session URLs) is only readable by users with an active `enrollments/{uid}_{cohortId}` document or admins.
3. **Identity & Role Integrity**: Users can only read/write their own `users/{userId}` document, cannot escalate `role` beyond `'member'`, and cannot spoof `userId` or `authorId` in `waitlistEntries`, `enrollments`, `memberProgress`, `communityPosts`, or `replies`.
4. **PII Isolation**: `waitlistEntries`, `enrollments`, and `users` contain email/WhatsApp PII and are strictly unreadable (`get`/`list`) by non-owners unless `isAdmin()`.
5. **Atomic Reply Counting**: Creating a reply in `communityPosts/{postId}/replies/{replyId}` must atomically increment `replyCount` by `1` on the parent post (`getAfter`) and match the parent's `visibility`.
6. **Temporal Integrity & Strict Allowlists**: All `createdAt`/`updatedAt` timestamps must equal `request.time`. All document writes must pass strict `keys().hasAll(...)` / `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
7. **Installment Balance Integrity**: `enrollments` updates (`paymentStatus` transitions from `'deposit_paid'` to `'confirmed'`) are restricted to verified admins only; non-admins cannot tamper with `installmentStage`, `parentReference`, or `balanceRemaining`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Role Escalation (`users`)**: `{ "uid": "<uid>", "displayName": "Attacker", "email": "a@b.com", "role": "admin", "createdAt": "<ts>", "updatedAt": "<ts>" }` -> `PERMISSION_DENIED` (only `'member'` allowed).
2. **Shadow Ghost Field (`users`)**: `{ "uid": "<uid>", "displayName": "A", "email": "a@b.com", "role": "member", "isVerified": true, ... }` -> `PERMISSION_DENIED` (`hasOnly` rejects `isVerified`).
3. **Spoofed Email Admin Bypass**: Auth token with `email: "officialinioluwaoladipupo@gmail.com"` and `email_verified: false` attempting `courses` write -> `PERMISSION_DENIED`.
4. **Cross-User PII Read (`waitlistEntries`)**: User B attempting `get` or `list` on `waitlistEntries` where `userId != B` -> `PERMISSION_DENIED`.
5. **Waitlist Identity Spoof**: User A creating `waitlistEntries` with `userId: "<UserB>"` -> `PERMISSION_DENIED`.
6. **Unenrolled Private Cohort Link Snooping**: Non-enrolled User A reading `cohortPrivate/cohort-1` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `communityPosts/` with a 300-char ID or invalid characters `../admin` -> `PERMISSION_DENIED` (`isValidId`).
8. **Value Poisoning on Update**: Updating `communityPosts` with a 10,000-character `body` -> `PERMISSION_DENIED` (`body.size() <= 2000`).
9. **Announcement Hijacking**: Non-admin member creating `communityPosts` with `category: "announcement"` -> `PERMISSION_DENIED`.
10. **Desynchronized Reply Without Parent Batch**: Creating `communityPosts/{postId}/replies/{replyId}` without atomically incrementing `replyCount` on parent -> `PERMISSION_DENIED` (`getAfter`).
11. **Backdated Timestamp Spoofing**: Creating `enrollments` with client-provided `createdAt` != `request.time` -> `PERMISSION_DENIED`.
12. **Terminal Enrollment Tampering**: Member updating their own `enrollments/{uid}_{cohortId}` `paymentStatus` or `cohortId` after creation -> `PERMISSION_DENIED`.
