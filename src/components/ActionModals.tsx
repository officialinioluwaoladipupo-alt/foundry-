import React, { useState } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFoundry } from '../context/FoundryContext';
import { EASE_ARCHITECTURAL } from './MotionPrimitives';
import type { Cohort, CourseDocument } from '../types/foundry';

interface WaitlistModalProps {
  course: CourseDocument;
  onClose: () => void;
  onSuccess: () => void;
}

export function WaitlistModal({ course, onClose, onSuccess }: WaitlistModalProps) {
  const { submitWaitlist } = useFoundry();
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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="waitlist-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        className="bg-[#292B27] border border-[#353734] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 shadow-2xl text-[#DFE2E2]"
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-mono text-[#D4FF3A] mb-1">
              {course.title} · {course.date_range}
            </p>
            <h2 id="waitlist-modal-title" className="text-2xl font-display font-semibold tracking-tight text-white">
              Join Cohort {course.cohort_number ?? 1} Waitlist
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center border border-[#353734] bg-[#222320] text-[#A2A6A0] hover:text-white cursor-pointer"
            aria-label="Close waitlist form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Join the waitlist'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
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
  onSuccess,
  onOpenPolicy,
}: EnrollmentModalProps) {
  const { submitEnrollment } = useFoundry();

  const tiers = [
    ...(course.status === 'early_bird'
      ? [
          {
            id: 'early-bird',
            name: 'Early-bird',
            price: course.pricing.ngn_early_bird,
            description: `First ${course.early_bird_limit} seats. Includes short testimonial & final showcase.`,
          },
        ]
      : []),
    {
      id: 'standard',
      name: course.status === 'self_paced' ? 'Self-Paced Edition' : 'Standard',
      price: course.pricing.ngn_standard,
      description:
        course.status === 'self_paced'
          ? 'Instant lifetime access to all recorded sessions, prompts, and checklists.'
          : `${course.format_label}, private community, and final showcase.`,
    },
  ];

  const [selectedTierId, setSelectedTierId] = useState(tiers[0]?.id || 'standard');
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

  const selectedTier = tiers.find((t) => t.id === selectedTierId) || tiers[0];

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
      await submitEnrollment({
        cohortId: cohort.id,
        courseId: course.id,
        tierId: selectedTier?.id || 'standard',
        tierName: selectedTier?.name || 'Standard',
        name,
        email,
        whatsapp,
        level,
        schoolOrStudio,
        projectsReady,
        paymentPlan,
        acceptedTerms: true,
      });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete seat reservation.');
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
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: EASE_ARCHITECTURAL }}
        className="bg-[#292B27] border border-[#353734] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-8 shadow-2xl text-[#DFE2E2]"
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
              {course.title} · {course.date_range}
            </p>
            <h2 id="enroll-modal-title" className="text-2xl font-display font-semibold tracking-tight text-white">
              Reserve your seat
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center border border-[#353734] bg-[#222320] text-[#A2A6A0] hover:text-white cursor-pointer"
            aria-label="Close enrollment form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <p className="text-xs font-medium text-[#DFE2E2] mb-2">Select pricing tier</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tiers.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`p-4 text-left rounded-xl border transition-colors cursor-pointer ${
                    selectedTierId === tier.id
                      ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                      : 'border-[#353734] bg-[#222320] hover:border-[#A2A6A0]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-white">{tier.name}</span>
                    <span className="font-mono text-sm font-medium tabular-nums text-[#D4FF3A]">
                      {tier.price}
                    </span>
                  </div>
                  <p className="text-xs text-[#A2A6A0] leading-relaxed">{tier.description}</p>
                </button>
              ))}
            </div>
          </div>

          {course.pricing.show_installments && course.status !== 'self_paced' && (
            <div>
              <p className="text-xs font-medium text-[#DFE2E2] mb-2">Payment schedule</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentPlan('full')}
                  className={`p-3.5 text-left rounded-xl border text-sm cursor-pointer ${
                    paymentPlan === 'full'
                      ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                      : 'border-[#353734] bg-[#222320]'
                  }`}
                >
                  <span className="font-medium block text-white">Pay in full</span>
                  <span className="text-xs text-[#A2A6A0]">{selectedTier?.price} today</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentPlan('installment')}
                  className={`p-3.5 text-left rounded-xl border text-sm cursor-pointer ${
                    paymentPlan === 'installment'
                      ? 'border-[#D4FF3A] bg-[#2A2F1E]'
                      : 'border-[#353734] bg-[#222320]'
                  }`}
                >
                  <span className="font-medium block text-white">Installments</span>
                  <span className="text-xs text-[#A2A6A0]">
                    {course.pricing.ngn_deposit} now · {course.pricing.ngn_balance} balance later
                  </span>
                </button>
              </div>
            </div>
          )}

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
                .
              </span>
            </label>
          </div>

          {error && <p className="text-sm text-[#FF7B7B]">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Confirming seat...' : 'Confirm seat reservation'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
