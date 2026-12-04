import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Play } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { resolveCourseCoverImage } from '../assets/studioAssets';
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
import { getCourseStatusBadge, getLiveSeatsCopy, resolveCourseCohort } from '../types/foundry';
import { isExternalUrl } from '../utils/url';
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

export function CourseDetailPage({
  courseSlug,
  onNavigate,
  onWaitlist,
  onEnroll,
}: CourseDetailPageProps) {
  const { courses, cohorts, featuredCourse, loadingCatalog } = useFoundry();
  const matchedCourse = courses.find((c) => c.slug === courseSlug || c.id === courseSlug);
  const course = matchedCourse || featuredCourse;
  const cohort = resolveCourseCohort(course, cohorts);

  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    setActiveGroupIdx(0);
    setOpenFaq(0);
  }, [course.id]);

  if (!matchedCourse && !loadingCatalog) {
    return (
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 sm:py-24">
        <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-6 sm:p-10 space-y-5">
          <p className="text-xs font-mono text-[#D4FF3A]">Course Not Found</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            We couldn&apos;t find that course track.
          </h1>
          <p className="text-sm sm:text-base text-[#A2A6A0] leading-relaxed">
            The course URL may have changed or is not published yet. Browse all active Foundry
            tracks below.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              Explore All Courses →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-5 py-3 text-sm font-medium rounded-full border border-[#353734] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
            >
              Back to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  const curriculumGroups = course.curriculum || [];
  const activeGroup = curriculumGroups[activeGroupIdx] || curriculumGroups[0];

  const isLiveCohort = course.delivery_mode === 'live_cohort' && course.status !== 'self_paced';
  const isSoldOut =
    isLiveCohort &&
    (course.status === 'early_bird' || course.status === 'standard') &&
    Boolean(cohort && (cohort.status === 'full' || cohort.seatsLeft <= 0));
  const seatsCopy = getLiveSeatsCopy(course, cohort);
  const statusBadge = getCourseStatusBadge(course, cohort);
  const earlyBirdActive =
    course.status === 'early_bird' &&
    Boolean(course.pricing.ngn_early_bird?.trim()) &&
    (!cohort || (cohort.earlyBird?.active !== false && (cohort.earlyBird?.seatsLeft ?? 1) > 0));
  const kickerText = isLiveCohort
    ? `${statusBadge} · ${course.duration_label} · ${course.format_label}${seatsCopy ? ` · ${seatsCopy}` : ''}`
    : `${statusBadge} · ${course.duration_label}`;

  const pricingHeading =
    isLiveCohort && course.cohort_number
      ? `Cohort ${course.cohort_number} Pricing (Capped at ${course.seat_cap} Students)`
      : 'Course Pricing';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 md:py-16 space-y-10 md:space-y-12">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs font-mono text-[#A2A6A0] min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className="hover:text-[#D4FF3A] transition-colors cursor-pointer shrink-0"
        >
          Courses
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-white truncate">{course.title}</span>
      </div>

      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <HeroEntrance className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3 tabular-nums leading-relaxed">{kickerText}</p>
          <h1 className="font-display text-[clamp(1.85rem,5vw,3.35rem)] font-bold tracking-tight leading-[1.06] text-white [text-wrap:balance] mb-4 sm:mb-5">
            {course.title}
          </h1>
          <p className="text-base md:text-lg text-[#DFE2E2] leading-relaxed mb-4 max-w-[60ch]">
            {course.subtitle}
          </p>
          <p className="text-xs font-mono text-[#A2A6A0] mb-6 sm:mb-8">Track: {course.track}</p>

          <DynamicCourseCta
            course={course}
            cohort={cohort}
            variant="hero"
            onWaitlist={onWaitlist}
            onEnroll={onEnroll}
            onOpenLesson={(lessonSlug) => onNavigate('lesson', { lessonSlug })}
            onOpenLessonsHub={() => onNavigate('lessons')}
          />
        </HeroEntrance>

        <HeroEntrance delay={0.1} className="lg:col-span-5">
          <StudioImage
            src={resolveCourseCoverImage(course.cover_image_url, 0)}
            alt={`${course.title} studio showcase`}
            aspectClass="aspect-[4/3] lg:aspect-auto lg:h-full"
          />
        </HeroEntrance>
      </section>

      {/* The Problem */}
      <DraftReveal>
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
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
          <section className="relative overflow-hidden bg-[#2A2F1E] border border-[#D4FF3A]/45 rounded-2xl p-5 sm:p-7 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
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
              className="relative z-10 w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-all duration-150 hover:-translate-y-0.5 text-center whitespace-normal sm:whitespace-nowrap shrink-0 cursor-pointer self-stretch sm:self-start lg:self-center"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>Watch Free Breakdown ({course.free_lesson.duration}) →</span>
            </button>
          </section>
        </DraftReveal>
      )}

      {/* Curriculum & Build Schedule */}
      {curriculumGroups.length > 0 && (
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-7 md:p-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6 mb-6 sm:mb-8">
            <div>
              <p className="text-xs font-mono text-[#D4FF3A] mb-2">Curriculum &amp; Build Schedule</p>
              <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white">
                Step-by-Step Build Plan
              </h2>
            </div>

            {curriculumGroups.length > 1 && (
              <div className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 bg-[#222320] border border-[#353734] rounded-xl w-full sm:w-auto self-start">
                {curriculumGroups.map((grp, idx) => (
                  <button
                    key={grp.group_label}
                    type="button"
                    onClick={() => setActiveGroupIdx(idx)}
                    className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer text-center ${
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
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-7 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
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
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-7 md:p-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-xs font-mono text-[#D4FF3A]">Enrollment &amp; Pricing</p>
            {seatsCopy && (
              <p className="text-xs font-mono text-[#A2A6A0] tabular-nums">{seatsCopy}</p>
            )}
          </div>
          <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white mb-6 sm:mb-8">
            {pricingHeading}
          </h2>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 ${
              isExternalUrl(course.pricing.gumroad_url) ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
            } gap-5 sm:gap-6 mb-8`}
          >
            {/* Primary Public Seat Card (Early-Bird or Standard) */}
            <div className="rounded-2xl border border-[#D4FF3A]/55 bg-[#2A2F1E] p-5 sm:p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-mono text-[#D4FF3A] mb-2">
                  {isSoldOut
                    ? `Cohort ${course.cohort_number ?? 1} Full`
                    : earlyBirdActive
                      ? 'Early-Bird Cohort Seat'
                      : course.status === 'self_paced'
                        ? 'Self-Paced Edition'
                        : 'Full Cohort Seat'}
                </p>
                <div className="flex flex-wrap items-baseline justify-between gap-2 sm:gap-4 mb-3">
                  <h3 className="font-display text-xl font-semibold text-white">
                    {earlyBirdActive ? 'Early-Bird' : 'Standard'}
                  </h3>
                  <div className="text-right">
                    <span className="font-mono text-2xl font-medium tabular-nums text-[#D4FF3A]">
                      {earlyBirdActive ? course.pricing.ngn_early_bird : course.pricing.ngn_standard}
                    </span>
                    {earlyBirdActive && (
                      <p className="font-mono text-xs text-[#A2A6A0] line-through tabular-nums">
                        {course.pricing.ngn_standard} Standard
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#DFE2E2]/85 leading-relaxed mb-6">
                  Full curriculum access, {course.format_label}, checklists, custom instructions,
                  private course group, and final showcase.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  course.status === 'waitlist' || course.status === 'closed' || isSoldOut
                    ? onWaitlist(course.id)
                    : onEnroll(course.id)
                }
                className="w-full py-2.5 px-4 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
              >
                {isSoldOut
                  ? `Cohort ${course.cohort_number ?? 1} Full · Join Cohort ${course.next_cohort_number ?? (course.cohort_number ?? 1) + 1} Waitlist`
                  : course.status === 'closed'
                    ? `Registration Closed · Join Cohort ${course.next_cohort_number ?? (course.cohort_number ?? 1) + 1} Waitlist`
                    : course.status === 'waitlist'
                      ? `Join Cohort ${course.cohort_number ?? 1} Waitlist`
                      : course.status === 'self_paced'
                        ? `Self-Paced · Enroll Now (${course.pricing.ngn_standard})`
                        : earlyBirdActive
                          ? `Early-Bird Open · Reserve Seat (${course.pricing.ngn_early_bird})`
                          : `Registration Open · Reserve Seat (${course.pricing.ngn_standard})`}
              </button>
            </div>

            {/* Installment & Waitlist Code Card */}
            <div className="rounded-2xl border border-[#353734] bg-[#222320] p-5 sm:p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-mono text-[#D4FF3A] mb-2">
                  {course.pricing.show_installments && course.status !== 'self_paced'
                    ? 'Flexible Payment & Codes'
                    : 'Code-Gated Access'}
                </p>
                <h3 className="font-display text-xl font-semibold text-white mb-3">
                  {course.pricing.show_installments && course.status !== 'self_paced'
                    ? '2-Part Installments & Course Codes'
                    : 'Waitlist & Installment Codes'}
                </h3>
                <p className="text-sm text-[#A2A6A0] leading-relaxed mb-6">
                  {course.status === 'waitlist' || course.status === 'closed' || isSoldOut
                    ? 'Join the waitlist to receive your private waitlist early-bird or installment code inside the course waitlist WhatsApp group.'
                    : course.pricing.show_installments && course.pricing.ngn_deposit?.trim()
                      ? `Split tuition into 2 parts (${course.pricing.ngn_deposit} deposit today, remaining balance before Week 2), or enter a waitlist/installment code inside checkout.`
                      : 'Waitlisted members or approved installment buyers can enter their course code inside checkout to verify waitlist status or unlock split payments.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  course.status === 'waitlist' || course.status === 'closed' || isSoldOut
                    ? onWaitlist(course.id)
                    : onEnroll(course.id)
                }
                className="w-full py-2.5 px-4 text-sm font-semibold rounded-full border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer"
              >
                {course.status === 'waitlist' || course.status === 'closed' || isSoldOut
                  ? 'Join Waitlist Group'
                  : course.pricing.show_installments
                    ? 'Choose Plan or Enter Code'
                    : 'Enter Course Code & Checkout'}
              </button>
            </div>

            {/* International Card (Gumroad) */}
            {isExternalUrl(course.pricing.gumroad_url) && (
              <div className="rounded-2xl border border-[#353734] bg-[#222320] p-5 sm:p-7 flex flex-col justify-between space-y-5">
                <div>
                  <p className="text-xs font-mono text-[#A2A6A0] mb-2">Outside Nigeria?</p>
                  <h3 className="font-display text-xl font-semibold text-white mb-3">
                    International Edition
                  </h3>
                  <p className="text-sm text-[#A2A6A0] leading-relaxed tabular-nums">
                    Pay in USD via Gumroad ({course.pricing.usd_standard}) for international cards and Apple Pay.
                  </p>
                </div>
                <a
                  href={course.pricing.gumroad_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 px-4 text-sm font-semibold rounded-full border border-[#353734] text-white hover:border-[#D4FF3A] hover:text-[#D4FF3A] transition-colors"
                >
                  <span>Checkout on Gumroad</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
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
                  className="bg-[#292B27] border border-[#353734] rounded-2xl px-4 sm:px-6 py-4 sm:py-5"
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
          <div className="relative overflow-hidden bg-[#D4FF3A] text-[#222320] rounded-2xl sm:rounded-3xl p-6 sm:p-8 md:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
            <SurfaceDitherPattern variant="lime" />
            <div className="relative z-10 max-w-xl">
              <p className="text-xs font-mono text-[#222320]/80 font-medium mb-2 tabular-nums">
                {kickerText}
              </p>
              <h2 className="font-display text-2xl md:text-4xl font-bold tracking-tight mb-2">
                Leave with a real architectural deliverable.
              </h2>
            </div>
            <div className="relative z-10 w-full lg:w-auto">
              <DynamicCourseCta
                course={course}
                cohort={cohort}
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
