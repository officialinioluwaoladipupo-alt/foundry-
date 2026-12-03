import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFoundry } from '../context/FoundryContext';
import { EASE_ARCHITECTURAL } from './MotionPrimitives';
import type { Cohort, CourseDocument } from '../types/foundry';

interface WaitlistModalProps {
  course: CourseDocument;
  onClose: () => void;
  onSuccess: () => void;
}

function isExternalUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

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

export function WaitlistModal({ course, onClose, onSuccess }: WaitlistModalProps) {
  const { submitWaitlist } = useFoundry();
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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        onClick={(e) => e.stopPropagation()}
        className={`bg-[#292B27] border border-[#353734] rounded-2xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 md:p-8 shadow-2xl text-[#DFE2E2] ${
          showEmbeddedForm ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        <div className="flex items-start justify-between gap-4 mb-5 sm:mb-6">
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
          <form onSubmit={handleSubmit} className="space-y-4">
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

            <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Saving...' : 'Join the waitlist'}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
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

interface DepositLookupResult {
  reference: string;
  customerName: string;
  amountFormatted: string;
  isWaitlisted?: boolean;
  paymentPlan?: 'full' | 'installment';
  installmentStage?: 'full' | 'deposit' | 'balance';
  balanceLabel?: string;
  installmentSummary?: {
    balanceKobo: number;
    balanceFormatted: string;
    balancePaid: boolean;
    balanceReference?: string;
    balancePaidAt?: string;
    maskedEmail?: string;
  };
}

interface EnrollmentModalProps {
  course: CourseDocument;
  cohort: Cohort;
  onClose: () => void;
  onSuccess: () => void;
  onOpenPolicy: (policy: 'refund' | 'privacy' | 'terms') => void;
}

export function EnrollmentModal({
  course,
  cohort,
  onClose,
  onOpenPolicy,
}: EnrollmentModalProps) {
  const [modalMode, setModalMode] = useState<'new' | 'balance'>('new');
  const [codeInput, setCodeInput] = useState('');
  const [checkingCode, setCheckingCode] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [appliedCode, setAppliedCode] = useState<AppliedAccessCode | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [level, setLevel] = useState('Architecture student');
  const [schoolOrStudio, setSchoolOrStudio] = useState('');
  const [projectsReady, setProjectsReady] = useState('4 to 6');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Part 2 Installment Balance state
  const [depositRefInput, setDepositRefInput] = useState('');
  const [balanceEmail, setBalanceEmail] = useState('');
  const [lookingUpDeposit, setLookingUpDeposit] = useState(false);
  const [depositLookupError, setDepositLookupError] = useState('');
  const [depositLookup, setDepositLookup] = useState<DepositLookupResult | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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

      // Direct Firestore single-doc fallback when running purely client-side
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

      if (data?.checkoutUrl && isExternalUrl(data.checkoutUrl)) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      if (data?.error) {
        setError(data.error);
        return;
      }

      // If API isn't mounted locally, only allow verified static URL if explicitly present
      const fallbackUrl = appliedCode
        ? appliedCode.paystackFallbackUrl
        : course.pricing.paystack_standard_url;
      if (!data && isExternalUrl(fallbackUrl)) {
        window.location.assign(fallbackUrl.trim());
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

  const handleLookupDeposit = async () => {
    const cleanRef = depositRefInput.trim();
    setDepositLookupError('');
    setError('');
    if (!/^[a-zA-Z0-9_.-]{4,100}$/.test(cleanRef)) {
      setDepositLookupError('Enter your Paystack deposit reference (from your initial receipt).');
      return;
    }

    setLookingUpDeposit(true);
    setDepositLookup(null);
    try {
      const response = await fetch('/api/paystack/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: cleanRef, courseId: course.id }),
      });
      const rawText = await response.text();
      let data: {
        configured?: boolean;
        verified?: boolean;
        message?: string;
        transaction?: DepositLookupResult & { courseId?: string };
      } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      if (!data) {
        setDepositLookupError('Unable to reach verification service right now.');
        return;
      }
      if (data.configured === false) {
        setDepositLookupError(
          data.message || 'Paystack verification is not configured on this server yet.'
        );
        return;
      }
      if (!data.verified || !data.transaction) {
        setDepositLookupError(
          data.message || 'We could not find a verified Paystack deposit with that reference.'
        );
        return;
      }
      if (data.transaction.courseId && data.transaction.courseId !== course.id) {
        setDepositLookupError('That Paystack deposit reference belongs to a different course.');
        return;
      }

      setDepositLookup(data.transaction);
      setDepositRefInput(data.transaction.reference);
    } catch {
      setDepositLookupError('Network error while checking deposit reference.');
    } finally {
      setLookingUpDeposit(false);
    }
  };

  const handleBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanRef = depositRefInput.trim();
    const cleanEmail = balanceEmail.trim();
    if (!/^[a-zA-Z0-9_.-]{4,100}$/.test(cleanRef)) {
      setError('Enter your valid Paystack deposit reference.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter the email address used for your initial deposit payment.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please confirm that you accept the Terms of Enrollment and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'balance',
          courseId: course.id,
          cohortId: cohort.id,
          depositReference: cleanRef,
          email: cleanEmail,
          acceptedTerms: true,
        }),
      });
      const rawText = await response.text();
      let data: {
        checkoutUrl?: string;
        message?: string;
        error?: string;
      } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      if (data?.checkoutUrl && isExternalUrl(data.checkoutUrl)) {
        window.location.assign(data.checkoutUrl);
        return;
      }
      setError(
        data?.error ||
          data?.message ||
          'Unable to start second-installment Paystack checkout right now.'
      );
    } catch {
      setError('Unable to reach checkout server. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none';

  const offerBadge = !appliedCode
    ? course.status === 'self_paced'
      ? 'SELF-PACED FULL ACCESS'
      : 'STANDARD FULL ENROLLMENT'
    : appliedCode.tierType === 'early_bird_full'
      ? 'WAITLIST EARLY-BIRD VERIFIED'
      : appliedCode.tierType === 'early_bird_installment'
        ? 'WAITLIST INSTALLMENT VERIFIED'
        : 'INSTALLMENT PLAN UNLOCKED';

  const offerTitle = !appliedCode
    ? course.status === 'self_paced'
      ? 'Self-Paced Edition'
      : 'Standard Cohort Seat'
    : appliedCode.tierType === 'early_bird_full'
      ? 'Waitlist Early-Bird Rate'
      : appliedCode.tierType === 'early_bird_installment'
        ? 'Waitlist 2-Part Installment'
        : 'Standard 2-Part Installment';

  const offerAmount = appliedCode ? appliedCode.amountLabel : course.pricing.ngn_standard;
  const offerSubtext = !appliedCode
    ? `Full seat access · ${course.format_label}, private course group, and final showcase.`
    : appliedCode.paymentPlan === 'installment'
      ? `Pay ${appliedCode.amountLabel} deposit today${appliedCode.balanceLabel ? ` · ${appliedCode.balanceLabel} balance due before Week 2` : ''}.`
      : 'Waitlist early-bird rate unlocked for one-time full payment.';

  const depositAlreadySettled = Boolean(
    depositLookup &&
      (depositLookup.paymentPlan !== 'installment' ||
        depositLookup.installmentStage === 'balance' ||
        depositLookup.installmentSummary?.balancePaid)
  );
  const dueBalanceFormatted =
    depositLookup?.installmentSummary?.balanceFormatted || depositLookup?.balanceLabel || '';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#292B27] border border-[#353734] rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 md:p-8 shadow-2xl text-[#DFE2E2]"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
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

        <div
          role="tablist"
          aria-label="Checkout mode"
          className="grid grid-cols-2 gap-1 p-1 mb-5 rounded-xl border border-[#353734] bg-[#222320]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modalMode === 'new'}
            onClick={() => {
              setModalMode('new');
              setError('');
            }}
            className={`min-h-[38px] px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              modalMode === 'new'
                ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                : 'text-[#A2A6A0] hover:text-white'
            }`}
          >
            New Enrollment
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modalMode === 'balance'}
            onClick={() => {
              setModalMode('balance');
              setError('');
            }}
            className={`min-h-[38px] px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              modalMode === 'balance'
                ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                : 'text-[#A2A6A0] hover:text-white'
            }`}
          >
            Pay 2nd Installment
          </button>
        </div>

        {modalMode === 'balance' ? (
          <form onSubmit={handleBalanceSubmit} className="space-y-5">
            <div className="p-4 rounded-xl border border-[#353734] bg-[#222320] space-y-2">
              <p className="text-[11px] font-mono text-[#D4FF3A]">PART 2 BALANCE SETTLEMENT</p>
              <p className="text-xs text-[#A2A6A0] leading-relaxed">
                Paid an installment deposit earlier? Enter your Paystack deposit reference and the
                email address from your original receipt. Your remaining balance is calculated
                automatically from your verified plan.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#DFE2E2]" htmlFor="bal-ref">
                Paystack deposit reference
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  id="bal-ref"
                  type="text"
                  required
                  value={depositRefInput}
                  onChange={(e) => {
                    setDepositRefInput(e.target.value);
                    setDepositLookup(null);
                    setDepositLookupError('');
                  }}
                  placeholder="e.g. T1234567890"
                  className={`${inputClass} font-mono`}
                />
                <button
                  type="button"
                  disabled={lookingUpDeposit || !depositRefInput.trim()}
                  onClick={() => void handleLookupDeposit()}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-xl border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] disabled:opacity-50 transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5"
                >
                  {lookingUpDeposit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{lookingUpDeposit ? 'Checking...' : 'Look Up Deposit'}</span>
                </button>
              </div>
              {depositLookupError && <p className="text-xs text-[#FF7B7B]">{depositLookupError}</p>}
            </div>

            {depositLookup && (
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  depositAlreadySettled
                    ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                    : 'border-[#D4FF3A]/60 bg-[#222320]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#D4FF3A] shrink-0" />
                    <span className="text-xs font-mono text-[#D4FF3A]">
                      {depositAlreadySettled ? 'ALREADY PAID IN FULL' : 'DEPOSIT VERIFIED'}
                    </span>
                    {depositLookup.isWaitlisted && (
                      <span className="px-2 py-0.5 rounded-full bg-[#2A2F1E] border border-[#D4FF3A]/50 text-[10px] font-mono text-[#D4FF3A]">
                        Waitlist Verified
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[#A2A6A0]">
                    Paid: {depositLookup.amountFormatted}
                  </span>
                </div>

                {depositAlreadySettled ? (
                  <p className="text-xs text-[#DFE2E2] leading-relaxed">
                    Already Paid in Full ✓
                    {depositLookup.installmentSummary?.balanceReference
                      ? ` (Settled via Ref: ${depositLookup.installmentSummary.balanceReference})`
                      : ' — no remaining balance is owed on this seat.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
                    <div className="text-xs text-[#A2A6A0]">
                      <p>
                        Seat holder: <strong className="text-white">{depositLookup.customerName}</strong>
                      </p>
                      {depositLookup.installmentSummary?.maskedEmail && (
                        <p className="text-[11px] font-mono mt-0.5">
                          Receipt email: {depositLookup.installmentSummary.maskedEmail}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] font-mono text-[#A2A6A0]">
                        REMAINING BALANCE
                      </span>
                      <span className="font-mono text-lg font-semibold text-[#D4FF3A] tabular-nums">
                        {dueBalanceFormatted}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#DFE2E2] mb-1.5" htmlFor="bal-email">
                Email address (must match your deposit receipt)
              </label>
              <input
                id="bal-email"
                type="email"
                required
                value={balanceEmail}
                onChange={(e) => setBalanceEmail(e.target.value)}
                placeholder="you@domain.com"
                className={inputClass}
              />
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
                  . Settling your 2nd installment clears your balance in full.
                </span>
              </label>
            </div>

            {error && <p className="text-sm text-[#FF7B7B]">{error}</p>}

            <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || depositAlreadySettled}
                className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Opening Paystack...'
                  : depositAlreadySettled
                    ? 'Balance Already Settled'
                    : dueBalanceFormatted
                      ? `Pay ${dueBalanceFormatted} Balance on Paystack`
                      : 'Pay Remaining Balance on Paystack'}
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Active Pricing Offer Summary */}
          <div
            className={`p-4 rounded-xl border ${
              appliedCode ? 'border-[#D4FF3A] bg-[#2A2F1E]' : 'border-[#353734] bg-[#222320]'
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

          <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Opening Paystack...' : `Pay ${offerAmount} on Paystack`}
            </button>
          </div>
        </form>
        )}
      </motion.div>
    </motion.div>
  );
}
