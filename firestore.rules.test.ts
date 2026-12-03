/**
 * Payload-First Security Test Cases for Foundry by IVO Firestore Rules.
 * Covers the Dirty Dozen payloads documented in security_spec.md.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Role Escalation on User Profile',
    collection: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User attempts to register with role: "admin" instead of "member".',
    payload: { uid: 'attacker_uid', displayName: 'Attacker', email: 'a@b.com', role: 'admin' }
  },
  {
    id: 2,
    name: 'Shadow Ghost Field Injection',
    collection: 'users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User includes undeclared isVerified: true field rejected by hasOnly().',
    payload: { uid: 'attacker_uid', displayName: 'Attacker', email: 'a@b.com', role: 'member', isVerified: true }
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: 'courses/portfolio-14',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Token claims admin email without email_verified == true.'
  },
  {
    id: 4,
    name: 'Cross-User Waitlist PII Read',
    collection: 'waitlistEntries',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin queries waitlistEntries without matching userId == request.auth.uid.'
  },
  {
    id: 5,
    name: 'Waitlist Identity Spoofing',
    collection: 'waitlistEntries/entry_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'User A creates a waitlist entry claiming userId belongs to User B.',
    payload: { userId: 'victim_uid', courseId: 'portfolio-14' }
  },
  {
    id: 6,
    name: 'Unenrolled Private Cohort Link Snooping',
    collection: 'cohortPrivate/cohort-1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Signed-in user without an active enrollment reads cohortPrivate.'
  },
  {
    id: 7,
    name: 'ID Poisoning Attack',
    collection: 'communityPosts/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Document ID exceeds 128 chars or contains disallowed characters.'
  },
  {
    id: 8,
    name: 'Value Poisoning Body Exhaustion',
    collection: 'communityPosts/post_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Author attempts to update body with 10,000 characters exceeding 2,000-char limit.'
  },
  {
    id: 9,
    name: 'Announcement Category Hijacking',
    collection: 'communityPosts/post_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin member attempts to publish an official announcement or public showcase post.'
  },
  {
    id: 10,
    name: 'Desynchronized Reply Without Atomic Parent Counter',
    collection: 'communityPosts/post_1/replies/reply_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Creating a reply without a batched replyCount + 1 increment fails getAfter() check.'
  },
  {
    id: 11,
    name: 'Backdated Timestamp Spoofing',
    collection: 'enrollments/user_cohort-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Enrollment supplies forged createdAt instead of serverTimestamp().'
  },
  {
    id: 12,
    name: 'Enrollment Payment Status & Installment Tampering',
    collection: 'enrollments/user_cohort-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Non-admin attempts to alter paymentStatus from deposit_paid to confirmed or forge installmentStage.'
  }
];
