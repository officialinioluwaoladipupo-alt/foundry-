import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Play,
} from 'lucide-react';
import { useFoundry } from '../context/FoundryContext';
import { downloadAiSlopChecklist } from '../utils/checklistDownload';
import type { AppRoute } from '../components/Layout';

interface PaystackVerifiedTx {
  reference: string;
  email: string;
  customerName: string;
  phone: string;
  amountFormatted: string;
  paidAt: string;
  courseId?: string;
  cohortId?: string;
  tierName?: string;
  tierType?:
    | 'standard_full'
    | 'early_bird_full'
    | 'standard_installment'
    | 'early_bird_installment'
    | 'paystack';
  isWaitlisted?: boolean;
  paymentPlan?: 'full' | 'installment';
  installmentStage?: 'full' | 'deposit' | 'balance';
  parentReference?: string;
  balanceLabel?: string;
  balanceKobo?: number;
  installmentSummary?: {
    balanceKobo: number;
    balanceFormatted: string;
    balancePaid: boolean;
    balanceReference?: string;
    balancePaidAt?: string;
    maskedEmail?: string;
  };
  codeUsed?: string;
  level?: string;
  schoolOrStudio?: string;
  projectsReady?: string;
  courseGroupLink?: string;
}

type VerifyState =
  | { status: 'idle' }
  | { status: 'checking'; reference: string }
  | { status: 'verified'; tx: PaystackVerifiedTx }
  | { status: 'unconfigured'; reference: string }
  | { status: 'failed'; reference: string; message: string };

function extractPaystackReference(): string {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch = searchParams.get('reference') || searchParams.get('trxref');
    if (fromSearch && fromSearch.trim()) return fromSearch.trim();

    const hashQuery = window.location.hash.split('?')[1];
    if (hashQuery) {
      const hashParams = new URLSearchParams(hashQuery);
      const fromHash = hashParams.get('reference') || hashParams.get('trxref');
      if (fromHash && fromHash.trim()) return fromHash.trim();
    }
  } catch {
    // Ignore malformed query strings
  }
  return '';
}

interface WaitlistThankYouPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
}

export function WaitlistThankYouPage({ onNavigate }: WaitlistThankYouPageProps) {
  const { featuredCourse, featuredCohort } = useFoundry();

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">Waitlist confirmed</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          You&apos;re on the list!
        </h1>
        <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-8">
          Waitlist members receive a private early-bird access code inside the course waitlist
          WhatsApp group when seats open on{' '}
          <span className="text-white font-medium">{featuredCohort.earlyBird.opens}</span> ahead of{' '}
          <span className="text-white font-medium">{featuredCourse.date_range}</span>.
        </p>

        <div className="bg-[#222320] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 mb-8">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Included now</p>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            Free breakdown: {featuredCourse.free_lesson.title}
          </h2>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate('lesson', { lessonSlug: featuredCourse.free_lesson.slug })
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              Watch Free Lesson
            </button>
            <button
              type="button"
              onClick={downloadAiSlopChecklist}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium rounded-full border border-[#353734] bg-[#292B27] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#D4FF3A] shrink-0" />
              Download Checklist ↓
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#353734] text-sm">
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="font-medium text-[#D4FF3A] hover:underline underline-offset-4 cursor-pointer"
          >
            Enter the Foundry community portal →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-[#A2A6A0] hover:text-white cursor-pointer"
          >
            Back to homepage
          </button>
        </div>
      </div>
    </div>
  );
}

interface OnboardingPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
}

export function OnboardingPage({ onNavigate }: OnboardingPageProps) {
  const { featuredCourse, featuredCohort, submitEnrollment } = useFoundry();
  const [verifyState, setVerifyState] = useState<VerifyState>({ status: 'idle' });
  const [manualReference, setManualReference] = useState('');
  const [copiedDepositRef, setCopiedDepositRef] = useState(false);
  const [balancePayEmail, setBalancePayEmail] = useState('');
  const [startingBalancePay, setStartingBalancePay] = useState(false);
  const [balancePayError, setBalancePayError] = useState('');
  const [completedSteps, setCompletedSteps] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('foundry_onboarding_steps_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const verifyReference = useCallback(
    async (reference: string) => {
      const cleanRef = reference.trim();
      if (!cleanRef) return;

      setVerifyState({ status: 'checking', reference: cleanRef });
      try {
        const response = await fetch('/api/paystack/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: cleanRef, courseId: featuredCourse.id }),
        });
        const rawText = await response.text();
        let data: {
          configured?: boolean;
          verified?: boolean;
          message?: string;
          transaction?: PaystackVerifiedTx;
        } | null = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }

        if (!data) {
          setVerifyState({
            status: 'failed',
            reference: cleanRef,
            message:
              'Automatic verification requires the live backend server. Your Paystack receipt remains valid.',
          });
          return;
        }

        if (data.configured === false) {
          setVerifyState({ status: 'unconfigured', reference: cleanRef });
          return;
        }

        if (!data.verified || !data.transaction) {
          setVerifyState({
            status: 'failed',
            reference: cleanRef,
            message: data.message || 'Unable to verify transaction reference automatically.',
          });
          return;
        }

        const tx = data.transaction;
        setVerifyState({ status: 'verified', tx });
        setBalancePayEmail(tx.email || '');
        setBalancePayError('');

        const resolvedStage: 'full' | 'deposit' | 'balance' =
          tx.installmentStage || (tx.paymentPlan === 'installment' ? 'deposit' : 'full');
        const resolvedSettled =
          resolvedStage === 'balance' ||
          tx.paymentPlan !== 'installment' ||
          Boolean(tx.installmentSummary?.balancePaid);
        const resolvedBalanceRemaining = resolvedSettled
          ? '₦0 (Settled)'
          : tx.installmentSummary?.balanceFormatted || tx.balanceLabel || '';

        const storageKey = `foundry_paystack_recorded_${tx.reference}`;
        let alreadyRecorded = false;
        try {
          alreadyRecorded = window.localStorage.getItem(storageKey) === '1';
        } catch {
          alreadyRecorded = false;
        }

        if (!alreadyRecorded) {
          const safeName =
            (tx.customerName || '').trim().length >= 2
              ? tx.customerName.trim()
              : 'Foundry Student';
          const safeEmail =
            (tx.email || '').trim().length >= 5 ? tx.email.trim() : 'buyer@paystack.co';
          const safePhone =
            (tx.phone || '').trim().length >= 6
              ? tx.phone.trim()
              : 'Provided at Paystack';

          try {
            await submitEnrollment({
              enrollmentId: `enr_paystack_${tx.reference}`,
              cohortId: tx.cohortId || featuredCohort.id,
              courseId: tx.courseId || featuredCourse.id,
              tierId: tx.tierType || 'paystack',
              tierName: tx.tierName || 'Paystack Confirmed',
              tierType: tx.tierType,
              isWaitlisted: tx.isWaitlisted,
              accessCodeUsed: tx.codeUsed,
              name: safeName,
              email: safeEmail,
              whatsapp: safePhone,
              level: tx.level || 'Student',
              schoolOrStudio: tx.schoolOrStudio || 'Paystack Checkout',
              projectsReady: tx.projectsReady || '3',
              paymentPlan: tx.paymentPlan === 'installment' ? 'installment' : 'full',
              paymentStatus: resolvedSettled ? 'confirmed' : 'deposit_paid',
              installmentStage: resolvedStage,
              parentReference: tx.parentReference,
              balanceRemaining: resolvedBalanceRemaining,
              paymentReference: tx.reference,
              amountPaid: tx.amountFormatted,
              acceptedTerms: true,
            });
            try {
              window.localStorage.setItem(storageKey, '1');
            } catch {
              // Ignore storage quota errors
            }
          } catch {
            // Verification succeeded; admin sync can backfill if public write is gated
          }
        }
      } catch {
        setVerifyState({
          status: 'failed',
          reference: cleanRef,
          message: 'Network error while verifying transaction. Your Paystack receipt remains valid.',
        });
      }
    },
    [featuredCohort.id, featuredCourse.id, submitEnrollment]
  );

  useEffect(() => {
    const reference = extractPaystackReference();
    if (!reference) return;
    void verifyReference(reference);
  }, [verifyReference]);

  const toggleStep = (stepId: string) => {
    const next = completedSteps.includes(stepId)
      ? completedSteps.filter((id) => id !== stepId)
      : [...completedSteps, stepId];
    setCompletedSteps(next);
    try {
      window.localStorage.setItem('foundry_onboarding_steps_v1', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopyDepositRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedDepositRef(true);
      window.setTimeout(() => setCopiedDepositRef(false), 2200);
    } catch {
      // Ignore clipboard permissions issues
    }
  };

  const handleStartBalanceCheckout = async (tx: PaystackVerifiedTx) => {
    setBalancePayError('');
    const targetEmail = (balancePayEmail || tx.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setBalancePayError('Enter the email address from your original Paystack deposit receipt.');
      return;
    }

    setStartingBalancePay(true);
    try {
      const response = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'balance',
          courseId: tx.courseId || featuredCourse.id,
          cohortId: tx.cohortId || featuredCohort.id,
          depositReference: tx.reference,
          email: targetEmail,
          acceptedTerms: true,
        }),
      });
      const rawText = await response.text();
      let data: { checkoutUrl?: string; error?: string; message?: string } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      if (data?.checkoutUrl && /^https?:\/\//i.test(data.checkoutUrl)) {
        window.location.assign(data.checkoutUrl);
        return;
      }
      setBalancePayError(
        data?.error || data?.message || 'Unable to start Paystack balance payment right now.'
      );
    } catch {
      setBalancePayError('Network error while starting balance checkout.');
    } finally {
      setStartingBalancePay(false);
    }
  };

  const verifiedGroupLink =
    verifyState.status === 'verified' ? verifyState.tx.courseGroupLink : undefined;

  const steps = [
    {
      id: 'step-group',
      number: '01',
      title: 'Join the enrolled course group (not the waitlist group)',
      detail: verifiedGroupLink
        ? 'Your payment is confirmed. Open the official enrolled cohort WhatsApp group link below.'
        : 'Once your Paystack payment reference is verified above, your official enrolled cohort group link unlocks here.',
      link: verifiedGroupLink,
    },
    {
      id: 'step-projects',
      number: '02',
      title: 'Gather 4 to 6 projects with your drawings and renders, and write a short bio',
      detail:
        'Organize high-resolution floorplans, sections, renders, and a 3-sentence bio in one folder.',
    },
    {
      id: 'step-accounts',
      number: '03',
      title: 'Create free Google and GitHub accounts',
      detail: 'You will connect Google AI Studio, GitHub, and Firebase on Day 4.',
    },
  ];

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#D4FF3A]/45 rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3 tabular-nums">
          Cohort {featuredCourse.cohort_number ?? 1} · {featuredCourse.date_range} · Enrollment Verification
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          {verifyState.status === 'verified'
            ? 'Welcome to Foundry by IVO! Your seat is confirmed.'
            : 'Complete Paystack verification to unlock your cohort group.'}
        </h1>

        {verifyState.status === 'checking' && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#353734] bg-[#222320] px-4 py-3 text-xs text-[#DFE2E2]">
            <Loader2 className="w-4 h-4 text-[#D4FF3A] animate-spin shrink-0" />
            <span className="font-mono">
              Verifying Paystack payment ({verifyState.reference})...
            </span>
          </div>
        )}

        {verifyState.status === 'verified' && (
          <div className="mb-6 rounded-2xl border border-[#D4FF3A] bg-[#222320] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#D4FF3A] mt-0.5 shrink-0" />
              <div className="text-xs space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-[#D4FF3A] font-medium break-all">
                    Payment verified · {verifyState.tx.amountFormatted} · Ref: {verifyState.tx.reference}
                  </p>
                  {verifyState.tx.isWaitlisted && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2A2F1E] border border-[#D4FF3A]/50 text-[10px] font-mono text-[#D4FF3A]">
                      Waitlist Verified
                    </span>
                  )}
                  {verifyState.tx.codeUsed && (
                    <span className="px-2 py-0.5 rounded-full bg-[#292B27] border border-[#353734] text-[10px] font-mono text-[#DFE2E2]">
                      Code: {verifyState.tx.codeUsed}
                    </span>
                  )}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                      verifyState.tx.installmentStage === 'balance' ||
                      verifyState.tx.paymentPlan !== 'installment' ||
                      verifyState.tx.installmentSummary?.balancePaid
                        ? 'bg-[#2A2F1E] border-[#D4FF3A]/50 text-[#D4FF3A]'
                        : 'bg-[#292B27] border-[#353734] text-[#DFE2E2]'
                    }`}
                  >
                    {verifyState.tx.installmentStage === 'balance'
                      ? '2nd Installment Cleared · Paid in Full ✓'
                      : verifyState.tx.paymentPlan === 'installment'
                        ? verifyState.tx.installmentSummary?.balancePaid
                          ? 'Installment Completed ✓'
                          : `Deposit Paid · Balance Due: ${
                              verifyState.tx.installmentSummary?.balanceFormatted ||
                              verifyState.tx.balanceLabel ||
                              featuredCourse.pricing.ngn_balance
                            }`
                        : 'Confirmed (Full)'}
                  </span>
                </div>
                <p className="text-[#A2A6A0]">
                  Seat recorded for <span className="text-white">{verifyState.tx.customerName}</span>{' '}
                  ({verifyState.tx.email}).
                </p>
                {verifyState.tx.installmentStage === 'balance' && verifyState.tx.parentReference && (
                  <p className="text-[11px] font-mono text-[#A2A6A0] break-all">
                    Parent Deposit Ref settled: {verifyState.tx.parentReference}
                  </p>
                )}
                {verifyState.tx.paymentPlan === 'installment' &&
                  verifyState.tx.installmentStage !== 'balance' &&
                  verifyState.tx.installmentSummary?.balancePaid &&
                  verifyState.tx.installmentSummary.balanceReference && (
                    <p className="text-[11px] font-mono text-[#D4FF3A] break-all">
                      Final balance settled via Ref: {verifyState.tx.installmentSummary.balanceReference}
                    </p>
                  )}
              </div>
            </div>

            {verifyState.tx.paymentPlan === 'installment' &&
              verifyState.tx.installmentStage !== 'balance' &&
              !verifyState.tx.installmentSummary?.balancePaid && (
                <div className="pt-3 border-t border-[#353734] rounded-xl bg-[#1A1B19]/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono text-[#D4FF3A]">
                        2ND INSTALLMENT BALANCE DUE BEFORE WEEK 2
                      </p>
                      <p className="text-xs text-[#DFE2E2] mt-0.5">
                        Remaining balance:{' '}
                        <strong className="text-white font-mono">
                          {verifyState.tx.installmentSummary?.balanceFormatted ||
                            verifyState.tx.balanceLabel ||
                            featuredCourse.pricing.ngn_balance}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyDepositRef(verifyState.tx.reference)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#353734] bg-[#222320] text-[11px] font-mono text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer"
                    >
                      <Copy className="w-3 h-3 text-[#D4FF3A]" />
                      <span>{copiedDepositRef ? 'Ref Copied!' : 'Copy Deposit Ref'}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-[#A2A6A0] leading-relaxed">
                    Save your deposit reference above (<span className="font-mono text-white">{verifyState.tx.reference}</span>)
                    or clear your Part 2 balance below when ready:
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      type="email"
                      value={balancePayEmail}
                      onChange={(e) => setBalancePayEmail(e.target.value)}
                      placeholder="Receipt email address"
                      className="w-full sm:flex-1 px-3 py-2 text-xs rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={startingBalancePay}
                      onClick={() => void handleStartBalanceCheckout(verifyState.tx)}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                    >
                      {startingBalancePay
                        ? 'Opening Paystack...'
                        : `Pay Remaining Balance (${
                            verifyState.tx.installmentSummary?.balanceFormatted ||
                            verifyState.tx.balanceLabel ||
                            featuredCourse.pricing.ngn_balance
                          })`}
                    </button>
                  </div>
                  {balancePayError && <p className="text-xs text-[#FF7B7B]">{balancePayError}</p>}
                </div>
              )}

            {verifyState.tx.courseGroupLink ? (
              <div className="pt-3 border-t border-[#353734] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#DFE2E2]">
                  Your official <strong className="text-white">enrolled course group</strong> link is unlocked:
                </p>
                <a
                  href={verifyState.tx.courseGroupLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors"
                >
                  <span>Join Official Course Group</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <p className="pt-3 border-t border-[#353734] text-xs text-[#A2A6A0]">
                Your paid course group invite will be sent directly to your WhatsApp/email once configured by the instructor.
              </p>
            )}
          </div>
        )}

        {verifyState.status === 'unconfigured' && (
          <div className="mb-6 rounded-2xl border border-[#353734] bg-[#222320] px-4 py-3 text-xs text-[#A2A6A0]">
            Redirect received (Ref: <span className="text-white font-mono">{verifyState.reference}</span>).
            Automatic verification activates once your Paystack secret key is configured.
          </div>
        )}

        {verifyState.status === 'failed' && (
          <div className="mb-6 rounded-2xl border border-[#FF7B7B]/40 bg-[#222320] px-4 py-3 text-xs text-[#DFE2E2]">
            Ref: <span className="text-white font-mono">{verifyState.reference}</span> ·{' '}
            {verifyState.message}
          </div>
        )}

        {verifyState.status !== 'verified' && (
          <div className="mb-6 rounded-2xl border border-[#353734] bg-[#222320] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-mono text-[#D4FF3A]">
              <Lock className="w-3.5 h-3.5" />
              <span>Course Group Link Protected</span>
            </div>
            <p className="text-xs text-[#A2A6A0] leading-relaxed">
              The enrolled cohort group invite link only unlocks after Paystack confirms your
              payment. If you just paid and weren&apos;t redirected automatically, enter your Paystack
              reference below:
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={manualReference}
                onChange={(e) => setManualReference(e.target.value)}
                placeholder="Paystack reference (e.g. T123456789)"
                className="w-full sm:flex-1 px-3.5 py-2.5 text-xs font-mono rounded-xl border border-[#353734] bg-[#1A1B19] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none"
              />
              <button
                type="button"
                disabled={verifyState.status === 'checking' || !manualReference.trim()}
                onClick={() => void verifyReference(manualReference)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-50 cursor-pointer shrink-0"
              >
                Verify Payment
              </button>
            </div>
          </div>
        )}

        <p className="text-base md:text-lg text-[#A2A6A0] mb-8 tabular-nums">
          Complete these three steps before {featuredCourse.date_range}:
        </p>

        <div className="divide-y divide-[#353734] border-t border-b border-[#353734] mb-8">
          {steps.map((step) => {
            const done = completedSteps.includes(step.id);
            return (
              <div key={step.id} className="py-5 flex items-start gap-4">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  onClick={() => toggleStep(step.id)}
                  className={`w-6 h-6 mt-0.5 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    done
                      ? 'bg-[#D4FF3A] border-[#D4FF3A] text-[#222320]'
                      : 'bg-[#222320] border-[#353734] hover:border-[#D4FF3A]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                </button>
                <div className="flex-1">
                  <p className="font-mono text-xs text-[#D4FF3A] mb-1 tabular-nums">
                    Step {step.number}
                  </p>
                  <h2 className="font-display text-base md:text-lg font-semibold text-white mb-1">
                    {step.title}
                  </h2>
                  <p className="text-sm text-[#A2A6A0] leading-relaxed">{step.detail}</p>
                  {step.link && (
                    <a
                      href={step.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-[#D4FF3A] hover:underline underline-offset-4"
                    >
                      <span>Open official cohort group link →</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-sm md:text-base text-[#DFE2E2] mb-8 tabular-nums">
          Cohort dates: <strong className="text-white">{featuredCourse.date_range}</strong>. Your
          first live session link will be shared inside the enrolled cohort group.
        </p>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
          >
            Open Foundry Community Portal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('course', { courseSlug: featuredCourse.slug })}
            className="w-full sm:w-auto min-h-[44px] px-5 py-3 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
          >
            Review curriculum &amp; schedule
          </button>
        </div>
      </div>
    </div>
  );
}
