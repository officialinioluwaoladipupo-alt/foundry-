import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Download, Loader2, Play } from 'lucide-react';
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
    <div className="max-w-[900px] mx-auto px-6 py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#353734] rounded-3xl p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">Waitlist confirmed</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          You&apos;re on the list!
        </h1>
        <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-8">
          Waitlist members get priority access to early-bird seats (
          <span className="text-white font-medium">{featuredCourse.pricing.ngn_early_bird}</span>)
          before they&apos;re announced publicly. Early-bird access opens{' '}
          <span className="text-white font-medium">{featuredCohort.earlyBird.opens}</span> ahead of{' '}
          <span className="text-white font-medium">{featuredCourse.date_range}</span>.
        </p>

        <div className="bg-[#222320] border border-[#353734] rounded-2xl p-6 md:p-8 mb-8">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Included now</p>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            Free breakdown: {featuredCourse.free_lesson.title}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate('lesson', { lessonSlug: featuredCourse.free_lesson.slug })
              }
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Watch Free Lesson
            </button>
            <button
              type="button"
              onClick={downloadAiSlopChecklist}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-full border border-[#353734] bg-[#292B27] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#D4FF3A]" />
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
  const { featuredCourse, featuredCohort, siteSettings, submitEnrollment } = useFoundry();
  const [verifyState, setVerifyState] = useState<VerifyState>({ status: 'idle' });
  const [completedSteps, setCompletedSteps] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('foundry_onboarding_steps_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const reference = extractPaystackReference();
    if (!reference) return;

    let cancelled = false;
    setVerifyState({ status: 'checking', reference });

    async function verifyAndRecord() {
      try {
        const response = await fetch('/api/paystack/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference }),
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

        if (cancelled) return;

        if (!data) {
          setVerifyState({
            status: 'failed',
            reference,
            message:
              'Automatic verification requires the live backend server. Your Paystack receipt remains valid.',
          });
          return;
        }

        if (data.configured === false) {
          setVerifyState({ status: 'unconfigured', reference });
          return;
        }

        if (!data.verified || !data.transaction) {
          setVerifyState({
            status: 'failed',
            reference,
            message: data.message || 'Unable to verify transaction reference automatically.',
          });
          return;
        }

        const tx = data.transaction;
        setVerifyState({ status: 'verified', tx });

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
              tierId: 'paystack',
              tierName: tx.tierName || 'Paystack Confirmed',
              name: safeName,
              email: safeEmail,
              whatsapp: safePhone,
              level: 'Student',
              schoolOrStudio: 'Paystack Checkout',
              projectsReady: 'Pending',
              paymentPlan: 'full',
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
            // Verification still succeeded; admin sync can backfill if public write is gated
          }
        }
      } catch {
        if (!cancelled) {
          setVerifyState({
            status: 'failed',
            reference,
            message: 'Network error while verifying transaction. Your Paystack receipt remains valid.',
          });
        }
      }
    }

    void verifyAndRecord();
    return () => {
      cancelled = true;
    };
  }, [featuredCohort.id, featuredCourse.id, submitEnrollment]);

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

  const steps = [
    {
      id: 'step-group',
      number: '01',
      title: 'Join the cohort group',
      detail: 'Open the Foundry community group to introduce yourself and follow pre-cohort prep.',
      link: siteSettings.community_url,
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
    <div className="max-w-[900px] mx-auto px-6 py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#D4FF3A]/45 rounded-3xl p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3 tabular-nums">
          Cohort {featuredCourse.cohort_number ?? 1} · {featuredCourse.date_range} · Seat confirmed
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          Welcome to Foundry by IVO! Your seat is confirmed.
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
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#D4FF3A]/45 bg-[#222320] px-4 py-3.5">
            <CheckCircle2 className="w-4 h-4 text-[#D4FF3A] mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <p className="font-mono text-[#D4FF3A] font-medium">
                Payment verified · {verifyState.tx.amountFormatted} · Ref: {verifyState.tx.reference}
              </p>
              <p className="text-[#A2A6A0]">
                Seat recorded for <span className="text-white">{verifyState.tx.customerName}</span>{' '}
                ({verifyState.tx.email}).
              </p>
            </div>
          </div>
        )}

        {verifyState.status === 'unconfigured' && (
          <div className="mb-6 rounded-2xl border border-[#353734] bg-[#222320] px-4 py-3 text-xs text-[#A2A6A0]">
            Redirect received (Ref: <span className="text-white font-mono">{verifyState.reference}</span>).
            Automatic verification activates once your Paystack secret key is configured.
          </div>
        )}

        {verifyState.status === 'failed' && (
          <div className="mb-6 rounded-2xl border border-[#353734] bg-[#222320] px-4 py-3 text-xs text-[#A2A6A0]">
            Ref: <span className="text-white font-mono">{verifyState.reference}</span> ·{' '}
            {verifyState.message}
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
                      rel="noreferrer"
                      className="inline-block mt-2 text-xs font-medium text-[#D4FF3A] hover:underline underline-offset-4"
                    >
                      Open cohort group link →
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-sm md:text-base text-[#DFE2E2] mb-8 tabular-nums">
          Cohort dates: <strong className="text-white">{featuredCourse.date_range}</strong>. Your
          first live session link will be shared inside the cohort group.
        </p>

        <div className="flex flex-wrap items-center gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
          >
            Open Cohort Community Portal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('course', { courseSlug: featuredCourse.slug })}
            className="px-5 py-3 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
          >
            Review curriculum &amp; schedule
          </button>
        </div>
      </div>
    </div>
  );
}
