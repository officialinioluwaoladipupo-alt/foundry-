import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Play } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SurfaceDitherPattern } from '../components/DitherBackdrop';
import { DynamicCourseCta } from '../components/DynamicCourseCta';
import {
  DraftReveal,
  DraftStagger,
  DraftStaggerItem,
  EASE_ARCHITECTURAL,
  HeroEntrance,
} from '../components/MotionPrimitives';
import { StudioImage } from '../components/StudioImage';
import { useFoundry } from '../context/FoundryContext';
import type { AppRoute, PolicySection } from '../components/Layout';

interface CourseDetailPageProps {
  courseSlug: string;
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => void;
  onWaitlist: (courseId: string) => void;
  onEnroll: (courseId: string) => void;
}

function isExternalUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export function CourseDetailPage({
  courseSlug,
  onNavigate,
  onWaitlist,
  onEnroll,
}: CourseDetailPageProps) {
  const { courses, featuredCourse } = useFoundry();
  const course =
    courses.find((c) => c.slug === courseSlug || c.id === courseSlug) || featuredCourse;

  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    setActiveGroupIdx(0);
    setOpenFaq(0);
  }, [course.id]);

  const curriculumGroups = course.curriculum || [];
  const activeGroup = curriculumGroups[activeGroupIdx] || curriculumGroups[0];

  const isLiveCohort = course.delivery_mode === 'live_cohort' && course.status !== 'self_paced';
  const kickerText = isLiveCohort
    ? `COHORT ${course.cohort_number ?? 1} · ${course.date_range} · ${course.duration_label} · ${course.format_label}`
    : `SELF-PACED · INSTANT ACCESS · ${course.duration_label}`;

  const pricingHeading =
    isLiveCohort && course.cohort_number
      ? `Cohort ${course.cohort_number} Pricing (Capped at ${course.seat_cap} Students)`
      : 'Course Pricing';

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 md:py-16 space-y-12">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-mono text-[#A2A6A0]">
        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className="hover:text-[#D4FF3A] transition-colors cursor-pointer"
        >
          Courses
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-white truncate">{course.title}</span>
      </div>

      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <HeroEntrance className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3 tabular-nums">{kickerText}</p>
          <h1 className="font-display text-[clamp(2rem,3.8vw,3.35rem)] font-bold tracking-tight leading-[1.06] text-white [text-wrap:balance] mb-5">
            {course.title}
          </h1>
          <p className="text-base md:text-lg text-[#DFE2E2] leading-relaxed mb-4 max-w-[60ch]">
            {course.subtitle}
          </p>
          <p className="text-xs font-mono text-[#A2A6A0] mb-8">Track: {course.track}</p>

          <DynamicCourseCta
            course={course}
            variant="hero"
            onWaitlist={onWaitlist}
            onEnroll={onEnroll}
            onOpenLesson={(lessonSlug) => onNavigate('lesson', { lessonSlug })}
            onOpenLessonsHub={() => onNavigate('lessons')}
          />
        </HeroEntrance>

        <HeroEntrance delay={0.1} className="lg:col-span-5">
          <StudioImage
            src={
              course.cover_image_url &&
              (/^https?:\/\//i.test(course.cover_image_url.trim()) ||
                course.cover_image_url.trim().startsWith('/'))
                ? course.cover_image_url.trim()
                : '/src/assets/images/course_portfolio_showcase_1796278183056.jpg'
            }
            alt={`${course.title} studio showcase`}
            aspectClass="aspect-[4/3] lg:aspect-auto lg:h-full"
          />
        </HeroEntrance>
      </section>

      {/* The Problem */}
      <DraftReveal>
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <p className="text-xs font-mono text-[#D4FF3A] mb-2">The Problem</p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white [text-wrap:balance]">
              {course.problem.heading}
            </h2>
          </div>
          <div className="lg:col-span-8 space-y-4">
            {course.problem.paragraphs.map((para, idx) => (
              <p key={idx} className="text-base text-[#DFE2E2]/90 leading-relaxed max-w-[65ch]">
                {para}
              </p>
            ))}
            {course.problem.core_shift_statement && (
              <div className="mt-4 bg-[#2A2F1E] border border-[#D4FF3A]/45 rounded-xl p-5">
                <p className="text-xs font-mono text-[#D4FF3A] mb-1.5">The Shift</p>
                <p className="text-sm md:text-base font-medium text-white leading-relaxed">
                  {course.problem.core_shift_statement}
                </p>
              </div>
            )}
          </div>
        </section>
      </DraftReveal>

      {/* What You Leave With (Deliverables) */}
      {course.deliverables.length > 0 && (
        <section>
          <DraftReveal className="mb-6">
            <p className="text-xs font-mono text-[#D4FF3A] mb-2">Deliverables</p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white">
              What You Leave With
            </h2>
          </DraftReveal>

          <DraftStagger className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {course.deliverables.map((item, idx) => (
              <DraftStaggerItem key={`${item.title}-${idx}`}>
                <motion.div
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                  className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl p-6 flex flex-col justify-between h-full"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3 text-xs font-mono">
                      <span className="text-[#D4FF3A] tabular-nums">
                        0{idx + 1}
                      </span>
                      <span className="uppercase tracking-wider text-[#A2A6A0]">
                        {item.artifact_type}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white mb-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#A2A6A0] leading-relaxed">{item.description}</p>
                  </div>
                </motion.div>
              </DraftStaggerItem>
            ))}
          </DraftStagger>
        </section>
      )}

      {/* Course Free Preview */}
      {course.free_lesson.is_published && (
        <DraftReveal>
          <section className="relative overflow-hidden bg-[#2A2F1E] border border-[#D4FF3A]/45 rounded-2xl p-7 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <SurfaceDitherPattern variant="dark" />
            <div className="relative z-10 max-w-2xl">
              <p className="text-xs font-mono text-[#D4FF3A] mb-2">
                {course.free_lesson.badge} · {course.free_lesson.duration}
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold text-white mb-2">
                {course.free_lesson.title}
              </h2>
              <p className="text-sm md:text-base text-[#DFE2E2]/85 leading-relaxed">
                {course.free_lesson.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('lesson', { lessonSlug: course.free_lesson.slug })}
              className="relative z-10 inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-all duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-center"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Watch Free Breakdown ({course.free_lesson.duration}) →</span>
            </button>
          </section>
        </DraftReveal>
      )}

      {/* Curriculum & Build Schedule */}
      {curriculumGroups.length > 0 && (
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-7 md:p-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs font-mono text-[#D4FF3A] mb-2">Curriculum &amp; Build Schedule</p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white">
                Step-by-Step Build Plan
              </h2>
            </div>

            {curriculumGroups.length > 1 && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#222320] border border-[#353734] rounded-xl self-start">
                {curriculumGroups.map((grp, idx) => (
                  <button
                    key={grp.group_label}
                    type="button"
                    onClick={() => setActiveGroupIdx(idx)}
                    className={`px-4 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      activeGroupIdx === idx
                        ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                        : 'text-[#A2A6A0] hover:text-white'
                    }`}
                  >
                    {grp.group_label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeGroup && (
            <>
              <p className="text-sm font-mono text-[#D4FF3A] mb-4">{activeGroup.group_label}</p>
              <div className="divide-y divide-[#353734] border-t border-b border-[#353734]">
                {activeGroup.items.map((item, idx) => (
                  <div
                    key={`${item.step_label}-${idx}`}
                    className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-baseline"
                  >
                    <span className="md:col-span-2 font-mono text-xs text-[#D4FF3A] font-medium tabular-nums">
                      {item.step_label}
                    </span>
                    <div className="md:col-span-4">
                      <h3 className="font-display text-base font-semibold text-white">
                        {item.title}
                      </h3>
                    </div>
                    <div className="md:col-span-6 space-y-1.5">
                      <p className="text-sm text-[#A2A6A0] leading-relaxed">{item.summary}</p>
                      {item.deliverable_output && (
                        <p className="text-xs font-mono text-[#DFE2E2]">
                          Deliverable: <span className="text-[#D4FF3A]">{item.deliverable_output}</span>
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Prerequisites */}
      {course.prerequisites.length > 0 && (
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-7 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <p className="text-xs font-mono text-[#D4FF3A] mb-2">Prerequisites</p>
            <h2 className="font-display text-2xl font-semibold text-white">
              What You Need Before Day 1
            </h2>
          </div>
          <div className="lg:col-span-8">
            <ul className="divide-y divide-[#353734] border-t border-b border-[#353734]">
              {course.prerequisites.map((req, idx) => (
                <li key={idx} className="py-3.5 flex items-baseline gap-4 text-sm text-[#DFE2E2]">
                  <span className="font-mono text-xs text-[#D4FF3A] tabular-nums shrink-0">
                    0{idx + 1}
                  </span>
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Enrollment & Pricing */}
      {course.pricing.is_announced && (
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-7 md:p-10">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Enrollment &amp; Pricing</p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white mb-8">
            {pricingHeading}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            {/* Early-Bird Card */}
            {(course.status === 'waitlist' || course.status === 'early_bird') && (
              <div className="rounded-2xl border border-[#D4FF3A]/55 bg-[#2A2F1E] p-7 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-mono text-[#D4FF3A] mb-2">
                    First {course.early_bird_limit} seats
                  </p>
                  <div className="flex items-baseline justify-between gap-4 mb-3">
                    <h3 className="font-display text-xl font-semibold text-white">Early-Bird</h3>
                    <span className="font-mono text-2xl font-medium tabular-nums text-[#D4FF3A]">
                      {course.pricing.ngn_early_bird}
                    </span>
                  </div>
                  <p className="text-sm text-[#DFE2E2]/85 leading-relaxed mb-6">
                    Waitlist priority rate for the first {course.early_bird_limit} students who
                    commit to sharing a short testimonial and presenting at the final showcase.
                  </p>
                </div>
                {course.status === 'early_bird' && isExternalUrl(course.pricing.paystack_early_url) ? (
                  <a
                    href={course.pricing.paystack_early_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center w-full py-2.5 px-4 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors"
                  >
                    Reserve Early-Bird Seat
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      course.status === 'early_bird' ? onEnroll(course.id) : onWaitlist(course.id)
                    }
                    className="w-full py-2.5 px-4 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
                  >
                    {course.status === 'early_bird'
                      ? `Reserve Early-Bird Seat — ${course.pricing.ngn_early_bird}`
                      : `Join Waitlist for Early-Bird (${course.pricing.ngn_early_bird})`}
                  </button>
                )}
              </div>
            )}

            {/* Standard Card */}
            <div className="rounded-2xl border border-[#353734] bg-[#222320] p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-mono text-[#A2A6A0] mb-2">
                  {course.status === 'self_paced' ? 'Self-Paced Edition' : 'Full Cohort Seat'}
                </p>
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h3 className="font-display text-xl font-semibold text-white">Standard</h3>
                  <span className="font-mono text-2xl font-medium tabular-nums text-[#D4FF3A]">
                    {course.pricing.ngn_standard}
                  </span>
                </div>
                <p className="text-sm text-[#A2A6A0] leading-relaxed mb-6">
                  Full curriculum access, {course.format_label}, checklists, custom instructions,
                  and community support.
                </p>
              </div>
              {(course.status === 'early_bird' ||
                course.status === 'standard' ||
                course.status === 'self_paced') &&
              isExternalUrl(course.pricing.paystack_standard_url) ? (
                <a
                  href={course.pricing.paystack_standard_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center w-full py-2.5 px-4 text-sm font-semibold rounded-full border border-[#D4FF3A] text-white hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors"
                >
                  Reserve Standard Seat — {course.pricing.ngn_standard}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    course.status === 'waitlist' || course.status === 'closed'
                      ? onWaitlist(course.id)
                      : onEnroll(course.id)
                  }
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-full border border-[#D4FF3A] text-white hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer"
                >
                  {course.status === 'waitlist' || course.status === 'closed'
                    ? 'Join Waitlist'
                    : `Reserve Seat — ${course.pricing.ngn_standard}`}
                </button>
              )}
            </div>

            {/* Installments or International Card */}
            <div className="rounded-2xl border border-[#353734] bg-[#222320] p-7 flex flex-col justify-between space-y-5">
              {course.pricing.show_installments && (
                <div>
                  <p className="text-xs font-mono text-[#D4FF3A] mb-1">2-Part Installment</p>
                  <p className="text-sm text-white font-medium mb-1 tabular-nums">
                    {course.pricing.ngn_deposit} deposit now · {course.pricing.ngn_balance} balance
                    before Week 2
                  </p>
                  {(course.status === 'standard' || course.status === 'early_bird') &&
                    (isExternalUrl(course.pricing.paystack_deposit_url) ? (
                      <a
                        href={course.pricing.paystack_deposit_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-2 text-xs font-medium text-[#D4FF3A] underline underline-offset-4"
                      >
                        Pay {course.pricing.ngn_deposit} Deposit via Paystack →
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onEnroll(course.id)}
                        className="mt-2 text-xs font-medium text-[#D4FF3A] underline underline-offset-4 cursor-pointer"
                      >
                        Choose Installment Plan →
                      </button>
                    ))}
                </div>
              )}

              <div className={course.pricing.show_installments ? 'pt-4 border-t border-[#353734]' : ''}>
                <p className="text-xs font-mono text-[#A2A6A0] mb-1">Outside Nigeria?</p>
                <p className="text-sm text-white font-medium mb-2 tabular-nums">
                  International Edition via Gumroad ({course.pricing.usd_standard})
                </p>
                {isExternalUrl(course.pricing.gumroad_url) ? (
                  <a
                    href={course.pricing.gumroad_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4FF3A] hover:underline"
                  >
                    <span>Checkout on Gumroad</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      course.status === 'waitlist' || course.status === 'closed'
                        ? onWaitlist(course.id)
                        : onEnroll(course.id)
                    }
                    className="text-xs font-medium text-[#D4FF3A] hover:underline cursor-pointer"
                  >
                    Request international access →
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-[#353734] text-xs text-[#A2A6A0] leading-relaxed">
            <p>
              <strong className="text-white">Hosting &amp; External Costs:</strong>{' '}
              {course.hosting_cost_note}
            </p>
            <p>
              <strong className="text-white">Refund Policy:</strong> {course.refund_policy}{' '}
              <button
                type="button"
                onClick={() => onNavigate('policies', { policy: 'refund' })}
                className="underline text-[#D4FF3A] cursor-pointer"
              >
                Read full refund policy
              </button>
            </p>
          </div>
        </section>
      )}

      {/* Student Showcase (Auto-hidden when empty) */}
      {course.testimonials.length > 0 && (
        <section>
          <div className="mb-6">
            <p className="text-xs font-mono text-[#D4FF3A] mb-2">Student Showcase</p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white">
              Built by Foundry Alumni
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {course.testimonials.map((t, idx) => (
              <div
                key={`${t.student_name}-${idx}`}
                className="bg-[#292B27] border border-[#353734] rounded-2xl p-6 flex flex-col justify-between space-y-4"
              >
                <p className="text-base text-[#DFE2E2] leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                <div className="pt-4 border-t border-[#353734] flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">{t.student_name}</p>
                    <p className="text-xs font-mono text-[#A2A6A0] tabular-nums">
                      {t.role_or_school} · Cohort {t.cohort_number}
                    </p>
                  </div>
                  {isExternalUrl(t.live_project_url) && (
                    <a
                      href={t.live_project_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#D4FF3A] hover:underline shrink-0"
                    >
                      <span>View Live Site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQs */}
      {course.faqs.length > 0 && (
        <section className="max-w-3xl">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Questions</p>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white mb-6">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {course.faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={`${item.question}-${idx}`}
                  className="bg-[#292B27] border border-[#353734] rounded-2xl px-6 py-5"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span className="font-display text-base font-medium text-white">
                      {item.question}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#D4FF3A] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#A2A6A0] shrink-0" />
                    )}
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.p
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16, ease: EASE_ARCHITECTURAL }}
                        className="mt-3 pt-3 border-t border-[#353734] text-sm text-[#A2A6A0] leading-relaxed"
                      >
                        {item.answer}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Bottom Vibrant Lime Banner */}
      <DraftReveal>
        <section>
          <div className="relative overflow-hidden bg-[#D4FF3A] text-[#222320] rounded-3xl p-8 md:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <SurfaceDitherPattern variant="lime" />
            <div className="relative z-10 max-w-xl">
              <p className="text-xs font-mono text-[#222320]/80 font-medium mb-2 tabular-nums">
                {kickerText}
              </p>
              <h2 className="font-display text-2xl md:text-4xl font-bold tracking-tight mb-2">
                Leave with a real architectural deliverable.
              </h2>
            </div>
            <div className="relative z-10">
              <DynamicCourseCta
                course={course}
                variant="limeBanner"
                onWaitlist={onWaitlist}
                onEnroll={onEnroll}
                onOpenLesson={(lessonSlug) => onNavigate('lesson', { lessonSlug })}
                onOpenLessonsHub={() => onNavigate('lessons')}
              />
            </div>
          </div>
        </section>
      </DraftReveal>
    </div>
  );
}
