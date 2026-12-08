import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFoundry } from '../context/FoundryContext';
import { EASE_ARCHITECTURAL } from './MotionPrimitives';
import { isExternalUrl } from '../utils/url';
import type { CourseDocument } from '../types/foundry';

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
