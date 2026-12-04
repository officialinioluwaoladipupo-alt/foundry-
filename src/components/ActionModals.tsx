import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFoundry } from '../context/FoundryContext';
import { EASE_ARCHITECTURAL } from './MotionPrimitives';
import { formatNairaFromKobo, parseNairaToKobo } from '../utils/adminHelpers';
import { isExternalUrl, safeExternalHref } from '../utils/url';
import type { Cohort, CourseDocument } from '../types/foundry';

interface WaitlistModalProps {
  course: CourseDocument;
  onClose: () => void;
  onSuccess: () => void;
}

let activeModalLockCount = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';
let savedHtmlOverscroll = '';

function toEmbeddableFormUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.hostname.includes('docs.google.com') && parsed.pathname.includes('/forms/')) {
      parsed.searchParams.set('embedded', 'true');
      return parsed.toString();
    }
    if (parsed.hostname.includes('tally.so') && parsed.pathname.startsWith('/r/')) {
      parsed.pathname = parsed.pathname.replace(/^\/r\//, '/embed/');
      parsed.searchParams.set('alignLeft', '1');
      parsed.searchParams.set('hideTitle', '1');
      parsed.searchParams.set('transparentBackground', '1');
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

function useModalA11y(
  dialogRef: React.RefObject<HTMLDivElement | null>,
  onClose: () => void
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousActive = document.activeElement as HTMLElement | null;

    if (activeModalLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      savedHtmlOverscroll = document.documentElement.style.overscrollBehavior;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.documentElement.style.overscrollBehavior = 'none';
    }
    activeModalLockCount += 1;

    const getFocusable = (): HTMLElement[] => {
      const root = dialogRef.current;
      if (!root) return [];
      const selector = [
        'a[href]',
        'button:not([disabled])',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
      ].join(',');
      return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
    };

    const rafId = window.requestAnimationFrame(() => {
      const focusable = getFocusable();
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !dialogRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialogRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      activeModalLockCount = Math.max(0, activeModalLockCount - 1);
      if (activeModalLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overflow = savedHtmlOverflow;
        document.documentElement.style.overscrollBehavior = savedHtmlOverscroll;
        if (previousActive && typeof previousActive.focus === 'function') {
          previousActive.focus();
        }
      }
    };
  }, [dialogRef]);
}

export function WaitlistModal({ course, onClose, onSuccess }: WaitlistModalProps) {
  const { submitWaitlist } = useFoundry();
  const dialogRef = useRef<HTMLDivElement>(null);
  const externalFormUrl = isExternalUrl(course.pricing.waitlist_url)
    ? course.pricing.waitlist_url.trim()
    : '';
  const [preferBuiltInForm, setPreferBuiltInForm] = useState(false);
  const showEmbeddedForm = Boolean(externalFormUrl) && !preferBuiltInForm;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [level, setLevel] = useState('Architecture student');
  const [schoolOrStudio, setSchoolOrStudio] = useState('');
  const [hasPortfolioSite, setHasPortfolioSite] = useState(false);
  const [biggestStruggle, setBiggestStruggle] = useState('');
  const [projectsReady, setProjectsReady] = useState('4 to 6');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useModalA11y(dialogRef, onClose);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !email.trim() || !whatsapp.trim() || !schoolOrStudio.trim() || !biggestStruggle.trim()) {
      setError('Please complete all required fields.');
      return;
    }
    setSubmitting(true);
    try {
      await submitWaitlist({
        courseId: course.id,
        name,
        email,
        whatsapp,
        level,
        schoolOrStudio,
        hasPortfolioSite,
        biggestStruggle,
        projectsReady,
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save waitlist entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none';

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm overscroll-contain touch-none flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        onClick={(e) => e.stopPropagation()}
        className={`bg-[#292B27] border border-[#353734] rounded-2xl w-full max-h-[90dvh] flex flex-col shadow-2xl text-[#DFE2E2] overflow-hidden outline-none ${
          showEmbeddedForm ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        <div className="p-5 sm:p-6 border-b border-[#353734] bg-[#292B27] shrink-0 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#D4FF3A] mb-1">
              {course.title} · {course.date_range}
            </p>
            <h2 id="waitlist-modal-title" className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-white">
              Join Cohort {course.cohort_number ?? 1} Waitlist
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl flex items-center justify-center border border-[#353734] bg-[#222320] text-[#A2A6A0] hover:text-white cursor-pointer shrink-0"
            aria-label="Close waitlist form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y min-h-0 flex-1 space-y-4">
        {showEmbeddedForm ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#353734] bg-[#222320] overflow-hidden">
              <iframe
                src={toEmbeddableFormUrl(externalFormUrl)}
                title={`${course.title} Waitlist Form`}
                className="w-full h-[56vh] sm:h-[62vh] min-h-[340px] sm:min-h-[420px] bg-white"
                loading="lazy"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#A2A6A0]">
              <button
                type="button"
                onClick={() => setPreferBuiltInForm(true)}
                className="underline underline-offset-4 hover:text-[#D4FF3A] cursor-pointer"
              >
                Use quick built-in waitlist form instead
              </button>
              <a
                href={externalFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#D4FF3A] hover:underline"
              >
                <span>Open form in new tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <form id="waitlist-form" onSubmit={handleSubmit} className="space-y-4">
            {externalFormUrl && (
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#353734] text-xs">
                <span className="text-[#A2A6A0]">Quick waitlist form</span>
                <button
                  type="button"
                  onClick={() => setPreferBuiltInForm(false)}
                  className="text-[#D4FF3A] hover:underline cursor-pointer"
                >
                  Back to embedded form
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-name">
                  Full name
                </label>
                <input
                  id="wl-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                  placeholder="Adaobi Okafor"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-email">
                  Email address
                </label>
                <input
                  id="wl-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder="you@domain.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-whatsapp">
                  WhatsApp number
                </label>
                <input
                  id="wl-whatsapp"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className={inputClass}
                  placeholder="+234 800 000 0000"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-level">
                  Current level
                </label>
                <select
                  id="wl-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  className={inputClass}
                >
                  <option value="Architecture student">Architecture student</option>
                  <option value="Recent graduate">Recent graduate</option>
                  <option value="Junior architect">Junior architect</option>
                  <option value="Practicing architect">Practicing architect</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-school">
                  School or studio
                </label>
                <input
                  id="wl-school"
                  type="text"
                  required
                  value={schoolOrStudio}
                  onChange={(e) => setSchoolOrStudio(e.target.value)}
                  className={inputClass}
                  placeholder="e.g. UNILAG / Studio Name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-projects">
                  Projects ready
                </label>
                <select
                  id="wl-projects"
                  value={projectsReady}
                  onChange={(e) => setProjectsReady(e.target.value)}
                  className={inputClass}
                >
                  <option value="0 to 2">0 to 2 projects</option>
                  <option value="3">3 projects</option>
                  <option value="4 to 6">4 to 6 projects</option>
                  <option value="6+">More than 6 projects</option>
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2.5 text-sm text-[#DFE2E2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasPortfolioSite}
                  onChange={(e) => setHasPortfolioSite(e.target.checked)}
                  className="w-4 h-4 accent-[#D4FF3A]"
                />
                I already have a portfolio website
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="wl-struggle">
                Your biggest struggle with your portfolio or digital workflow
              </label>
              <textarea
                id="wl-struggle"
                required
                rows={3}
                value={biggestStruggle}
                onChange={(e) => setBiggestStruggle(e.target.value)}
                className={inputClass}
                placeholder="PDF portfolios feel static and AI tools keep giving me generic layouts..."
              />
            </div>

            {error && <p className="text-sm text-[#FF7B7B]">{error}</p>}
          </form>
        )}
        </div>

        {!showEmbeddedForm && (
          <div className="p-4 sm:p-5 border-t border-[#353734] bg-[#292B27] shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="waitlist-form"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Join the waitlist'}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

interface AppliedAccessCode {
  code: string;
  tierType: 'early_bird_full' | 'standard_installment' | 'early_bird_installment';
  isWaitlisted: boolean;
  paymentPlan: 'full' | 'installment';
  amountLabel: string;
  balanceLabel?: string;
  amountKobo: number;
  paystackFallbackUrl?: string;
}

interface EnrollmentModalProps {
  course: CourseDocument;
  cohort: Cohort;
  onClose: () => void;
  onSuccess: () => void;
  onOpenPolicy: (policy: 'refund' | 'privacy' | 'terms') => void;
  onSwitchToWaitlist?: (courseId: string) => void;
}

export function EnrollmentModal({
  course,
  cohort,
  onClose,
  onOpenPolicy,
  onSwitchToWaitlist,
}: EnrollmentModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [codeInput, setCodeInput] = useState('');
  const [checkingCode, setCheckingCode] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [appliedCode, setAppliedCode] = useState<AppliedAccessCode | null>(null);
  const [paymentPlan, setPaymentPlan] = useState<'full' | 'installment'>('full');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [level, setLevel] = useState('Architecture student');
  const [schoolOrStudio, setSchoolOrStudio] = useState('');
  const [projectsReady, setProjectsReady] = useState('4 to 6');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useModalA11y(dialogRef, onClose);

  const isLiveCohort = course.delivery_mode !== 'self_paced' && course.status !== 'self_paced';
  const isSoldOut = isLiveCohort && (cohort.status === 'full' || cohort.seatsLeft <= 0);
  const nextCohortNum = course.next_cohort_number ?? (course.cohort_number ?? 1) + 1;

  const standardKobo = parseNairaToKobo(course.pricing.ngn_standard);
  const earlyBirdKobo = parseNairaToKobo(course.pricing.ngn_early_bird);
  const depositKobo = parseNairaToKobo(course.pricing.ngn_deposit);
  const configuredBalanceKobo = parseNairaToKobo(course.pricing.ngn_balance);

  const earlyBirdActive =
    course.status === 'early_bird' &&
    earlyBirdKobo > 0 &&
    cohort.earlyBird?.active !== false &&
    (cohort.earlyBird?.seatsLeft ?? 1) > 0;

  const baseTotalKobo = earlyBirdActive ? earlyBirdKobo : standardKobo;
  const baseTotalLabel = earlyBirdActive
    ? course.pricing.ngn_early_bird
    : course.pricing.ngn_standard;

  const canUsePublicInstallment =
    !appliedCode &&
    Boolean(course.pricing.show_installments) &&
    course.status !== 'self_paced' &&
    depositKobo > 0 &&
    depositKobo < baseTotalKobo;

  const effectivePlan: 'full' | 'installment' = canUsePublicInstallment ? paymentPlan : 'full';
  const publicBalanceKobo = earlyBirdActive
    ? Math.max(0, earlyBirdKobo - depositKobo)
    : configuredBalanceKobo || Math.max(0, standardKobo - depositKobo);
  const publicBalanceLabel =
    !earlyBirdActive && course.pricing.ngn_balance?.trim()
      ? course.pricing.ngn_balance.trim()
      : formatNairaFromKobo(publicBalanceKobo);

  const handleApplyCode = async () => {
    const normalized = codeInput.trim().toUpperCase();
    setCodeError('');
    if (!/^[A-Z0-9_-]{4,40}$/.test(normalized)) {
      setCodeError('Enter a valid course code (at least 4 letters or numbers).');
      return;
    }

    setCheckingCode(true);
    try {
      const response = await fetch('/api/paystack/validate-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course.id, code: normalized }),
      });
      const rawText = await response.text();
      let parsed: {
        valid?: boolean;
        message?: string;
        code?: string;
        tierType?: AppliedAccessCode['tierType'];
        isWaitlisted?: boolean;
        paymentPlan?: 'full' | 'installment';
        amountLabel?: string;
        balanceLabel?: string;
        amountKobo?: number;
        paystackFallbackUrl?: string;
      } | null = null;

      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (parsed && parsed.valid && parsed.code && parsed.tierType && parsed.amountLabel) {
        setAppliedCode({
          code: parsed.code,
          tierType: parsed.tierType,
          isWaitlisted: Boolean(parsed.isWaitlisted),
          paymentPlan: parsed.paymentPlan === 'installment' ? 'installment' : 'full',
          amountLabel: parsed.amountLabel,
          balanceLabel: parsed.balanceLabel || '',
          amountKobo: Number(parsed.amountKobo) || 0,
          paystackFallbackUrl: parsed.paystackFallbackUrl || '',
        });
        setCodeInput(parsed.code);
        return;
      }

      if (parsed && parsed.valid === false) {
        setCodeError(parsed.message || 'Invalid or inactive code for this course.');
        return;
      }

      const { doc: firestoreDoc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../lib/firebase');
      const snap = await getDoc(firestoreDoc(db, 'accessCodes', normalized));
      if (!snap.exists()) {
        setCodeError('Invalid or inactive code for this course.');
        return;
      }
      const data = snap.data();
      if (data.active !== true || data.courseId !== course.id) {
        setCodeError('Invalid or inactive code for this course.');
        return;
      }
      const maxUses = Number(data.maxUses) || 0;
      const usedCount = Number(data.usedCount) || 0;
      if (maxUses > 0 && usedCount >= maxUses) {
        setCodeError('This access code has reached its seat limit.');
        return;
      }
      setAppliedCode({
        code: String(data.code || normalized),
        tierType: data.tierType as AppliedAccessCode['tierType'],
        isWaitlisted: Boolean(data.isWaitlisted),
        paymentPlan: data.paymentPlan === 'installment' ? 'installment' : 'full',
        amountLabel: String(data.amountLabel || ''),
        balanceLabel: String(data.balanceLabel || ''),
        amountKobo: Number(data.amountKobo) || 0,
        paystackFallbackUrl:
          typeof data.paystackFallbackUrl === 'string' ? data.paystackFallbackUrl : '',
      });
      setCodeInput(String(data.code || normalized));
    } catch {
      setCodeError('Unable to check code right now. Please check your connection and try again.');
    } finally {
      setCheckingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSoldOut) return;
    setError('');
    if (!acceptedTerms) {
      setError('Please confirm that you accept the Terms of Enrollment and Privacy Policy.');
      return;
    }
    if (!name.trim() || !email.trim() || !whatsapp.trim() || !schoolOrStudio.trim()) {
      setError('Please complete all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: course.id,
          cohortId: cohort.id,
          code: appliedCode?.code || '',
          paymentPlan: appliedCode ? appliedCode.paymentPlan : effectivePlan,
          name: name.trim(),
          email: email.trim(),
          whatsapp: whatsapp.trim(),
          level,
          schoolOrStudio: schoolOrStudio.trim(),
          projectsReady,
          acceptedTerms: true,
        }),
      });

      const rawText = await response.text();
      let data: {
        mode?: 'dynamic' | 'static' | 'unconfigured';
        checkoutUrl?: string;
        message?: string;
        error?: string;
      } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      const safeRedirect = safeExternalHref(data?.checkoutUrl);
      if (safeRedirect) {
        window.location.assign(safeRedirect);
        return;
      }

      if (data?.error) {
        setError(data.error);
        return;
      }

      const fallbackUrl = appliedCode
        ? appliedCode.paystackFallbackUrl
        : effectivePlan === 'installment'
          ? course.pricing.paystack_deposit_url
          : earlyBirdActive
            ? course.pricing.paystack_early_url
            : course.pricing.paystack_standard_url;
      const safeFallback = safeExternalHref(fallbackUrl);
      if (!data && safeFallback) {
        window.location.assign(safeFallback);
        return;
      }

      setError(
        data?.message ||
          'Paystack checkout is not configured yet. Please contact Foundry support or check back shortly.'
      );
    } catch {
      setError('Unable to reach checkout server. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none';

  const offerBadge = appliedCode
    ? appliedCode.tierType === 'early_bird_full'
      ? 'WAITLIST EARLY-BIRD VERIFIED'
      : appliedCode.tierType === 'early_bird_installment'
        ? 'WAITLIST INSTALLMENT VERIFIED'
        : 'INSTALLMENT PLAN UNLOCKED'
    : effectivePlan === 'installment'
      ? earlyBirdActive
        ? 'EARLY-BIRD INSTALLMENT PLAN'
        : '2-PART INSTALLMENT PLAN'
      : earlyBirdActive
        ? 'EARLY-BIRD SEAT OPEN'
        : course.status === 'self_paced'
          ? 'SELF-PACED FULL ACCESS'
          : 'STANDARD FULL ENROLLMENT';

  const offerTitle = appliedCode
    ? appliedCode.tierType === 'early_bird_full'
      ? 'Waitlist Early-Bird Rate'
      : appliedCode.tierType === 'early_bird_installment'
        ? 'Waitlist 2-Part Installment'
        : 'Standard 2-Part Installment'
    : effectivePlan === 'installment'
      ? earlyBirdActive
        ? 'Early-Bird Deposit (Part 1)'
        : 'Standard Deposit (Part 1)'
      : earlyBirdActive
        ? 'Early-Bird Cohort Seat'
        : course.status === 'self_paced'
          ? 'Self-Paced Edition'
          : 'Standard Cohort Seat';

  const offerAmount = appliedCode
    ? appliedCode.amountLabel
    : effectivePlan === 'installment'
      ? course.pricing.ngn_deposit
      : baseTotalLabel;

  const offerSubtext = appliedCode
    ? appliedCode.paymentPlan === 'installment'
      ? `Pay ${appliedCode.amountLabel} deposit today${appliedCode.balanceLabel ? ` · ${appliedCode.balanceLabel} balance due before Week 2` : ''}.`
      : 'Waitlist early-bird rate unlocked for one-time full payment.'
    : effectivePlan === 'installment'
      ? `Pay ${course.pricing.ngn_deposit} deposit today · ${publicBalanceLabel} remaining balance due before Week 2.`
      : earlyBirdActive
        ? `Early-bird rate (${course.pricing.ngn_standard} standard) · ${course.format_label}, private course group, and final showcase.`
        : `Full seat access · ${course.format_label}, private course group, and final showcase.`;

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm overscroll-contain touch-none flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#292B27] border border-[#353734] rounded-2xl max-w-xl w-full max-h-[90dvh] flex flex-col shadow-2xl text-[#DFE2E2] overflow-hidden outline-none"
      >
        <div className="p-5 sm:p-6 border-b border-[#353734] bg-[#292B27] shrink-0 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
              {course.title} · {course.date_range}
            </p>
            <h2 id="enroll-modal-title" className="text-xl sm:text-2xl font-display font-semibold tracking-tight text-white">
              Checkout &amp; Seat Verification
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl flex items-center justify-center border border-[#353734] bg-[#222320] text-[#A2A6A0] hover:text-white cursor-pointer shrink-0"
            aria-label="Close enrollment form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y min-h-0 flex-1 space-y-5">
        {isSoldOut ? (
          <div className="rounded-2xl border border-[#D4FF3A]/45 bg-[#222320] p-5 sm:p-6 space-y-4">
            <p className="text-xs font-mono text-[#D4FF3A]">COHORT {course.cohort_number ?? 1} FULL</p>
            <h3 className="font-display text-xl font-semibold text-white">
              All seats in this cohort have been filled.
            </h3>
            <p className="text-sm text-[#A2A6A0] leading-relaxed">
              Join the Cohort {nextCohortNum} waitlist for priority early-bird access when the next
              intake opens.
            </p>
            <button
              type="button"
              onClick={() => {
                if (onSwitchToWaitlist) {
                  onSwitchToWaitlist(course.id);
                } else {
                  onClose();
                }
              }}
              className="w-full min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              Join Cohort {nextCohortNum} Waitlist
            </button>
          </div>
        ) : (
        <form id="enrollment-form" onSubmit={handleSubmit} className="space-y-5">
          {/* Active Pricing Offer Summary */}
          <div
            className={`p-4 rounded-xl border ${
              appliedCode || earlyBirdActive
                ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                : 'border-[#353734] bg-[#222320]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-mono text-[#D4FF3A]">{offerBadge}</span>
              {appliedCode && (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCode(null);
                    setCodeInput('');
                    setCodeError('');
                  }}
                  className="text-[11px] text-[#A2A6A0] hover:text-white underline cursor-pointer"
                >
                  Remove code
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 sm:gap-3 mb-1">
              <span className="text-base font-semibold text-white">{offerTitle}</span>
              <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#D4FF3A]">
                {offerAmount}
              </span>
            </div>
            <p className="text-xs text-[#A2A6A0] leading-relaxed">{offerSubtext}</p>
          </div>

          {/* Public Payment Plan Selector (when installments enabled and no access code applied) */}
          {canUsePublicInstallment && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentPlan('full')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentPlan === 'full'
                    ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                    : 'border-[#353734] bg-[#222320] hover:border-[#52554E]'
                }`}
              >
                <p className="text-[11px] font-mono text-[#D4FF3A] mb-0.5">PAY IN FULL</p>
                <p className="text-sm font-semibold text-white tabular-nums">{baseTotalLabel}</p>
                <p className="text-[11px] text-[#A2A6A0] mt-0.5">One-time full settlement</p>
              </button>
              <button
                type="button"
                onClick={() => setPaymentPlan('installment')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  paymentPlan === 'installment'
                    ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                    : 'border-[#353734] bg-[#222320] hover:border-[#52554E]'
                }`}
              >
                <p className="text-[11px] font-mono text-[#D4FF3A] mb-0.5">2-PART INSTALLMENT</p>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {course.pricing.ngn_deposit} today
                </p>
                <p className="text-[11px] text-[#A2A6A0] mt-0.5 tabular-nums">
                  {publicBalanceLabel} before Week 2
                </p>
              </button>
            </div>
          )}

          {/* Waitlist / Installment Code Input */}
          <div className="p-4 rounded-xl border border-[#353734] bg-[#222320]/70 space-y-2.5">
            <label className="block text-xs font-medium text-[#DFE2E2]" htmlFor="en-code">
              Have a waitlist or installment code?
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                id="en-code"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. WL-EB-XXXX)"
                disabled={Boolean(appliedCode)}
                className={`${inputClass} font-mono uppercase`}
              />
              <button
                type="button"
                disabled={checkingCode || Boolean(appliedCode) || !codeInput.trim()}
                onClick={() => void handleApplyCode()}
                className="min-h-[42px] px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              >
                {checkingCode ? 'Checking...' : appliedCode ? 'Applied' : 'Apply Code'}
              </button>
            </div>
            <p className="text-[11px] text-[#A2A6A0] leading-relaxed">
              Waitlist members: paste the code posted in the course waitlist WhatsApp group to verify your waitlist status or unlock installments.
            </p>
            {codeError && <p className="text-xs text-[#FF7B7B]">{codeError}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-name">
                Full name
              </label>
              <input
                id="en-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-email">
                Email address
              </label>
              <input
                id="en-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-whatsapp">
                WhatsApp number
              </label>
              <input
                id="en-whatsapp"
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className={inputClass}
                placeholder="+234 800 000 0000"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-school">
                School or studio
              </label>
              <input
                id="en-school"
                type="text"
                required
                value={schoolOrStudio}
                onChange={(e) => setSchoolOrStudio(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-level">
                Level
              </label>
              <select
                id="en-level"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className={inputClass}
              >
                <option value="Architecture student">Architecture student</option>
                <option value="Recent graduate">Recent graduate</option>
                <option value="Junior architect">Junior architect</option>
                <option value="Practicing architect">Practicing architect</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="en-projects">
                Projects ready
              </label>
              <select
                id="en-projects"
                value={projectsReady}
                onChange={(e) => setProjectsReady(e.target.value)}
                className={inputClass}
              >
                <option value="0 to 2">0 to 2 projects</option>
                <option value="3">3 projects</option>
                <option value="4 to 6">4 to 6 projects</option>
                <option value="6+">6+ projects</option>
              </select>
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-start gap-2.5 text-xs text-[#A2A6A0] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#D4FF3A]"
              />
              <span>
                I confirm I am 18 or older and agree to the{' '}
                <button
                  type="button"
                  onClick={() => onOpenPolicy('terms')}
                  className="underline text-[#DFE2E2] hover:text-[#D4FF3A] cursor-pointer"
                >
                  Terms of Enrollment
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => onOpenPolicy('refund')}
                  className="underline text-[#DFE2E2] hover:text-[#D4FF3A] cursor-pointer"
                >
                  Refund Policy
                </button>
                , and{' '}
                <button
                  type="button"
                  onClick={() => onOpenPolicy('privacy')}
                  className="underline text-[#DFE2E2] hover:text-[#D4FF3A] cursor-pointer"
                >
                  Privacy Policy
                </button>
                . Once payment clears, Paystack redirects to your enrolled cohort group link.
              </span>
            </label>
          </div>

          {error && <p className="text-sm text-[#FF7B7B]">{error}</p>}
        </form>
        )}
        </div>

        <div className="p-4 sm:p-5 border-t border-[#353734] bg-[#292B27] shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
          >
            {isSoldOut ? 'Close' : 'Cancel'}
          </button>
          {!isSoldOut && (
            <button
              type="submit"
              form="enrollment-form"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Opening Paystack...' : `Pay ${offerAmount} on Paystack`}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
