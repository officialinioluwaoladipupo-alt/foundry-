import { useMemo } from 'react';
import { ArrowRight, ArrowUpRight, Code2, Compass, Play, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { resolveCourseCoverImage, STUDIO_IMAGES } from '../assets/studioAssets';
import { SurfaceDitherPattern } from '../components/DitherBackdrop';
import { DynamicCourseCta } from '../components/DynamicCourseCta';
import {
  DraftReveal,
  DraftStagger,
  DraftStaggerItem,
  EASE_ARCHITECTURAL,
  HeroEntrance,
} from '../components/MotionPrimitives';
import { useFoundry } from '../context/FoundryContext';
import {
  getCourseStatusBadge,
  getLiveSeatsCopy,
  resolveCourseCohort,
} from '../types/foundry';
import { downloadAiSlopChecklist } from '../utils/checklistDownload';
import { safeExternalHref } from '../utils/url';
import type { AppRoute } from '../components/Layout';

interface HomePageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
  onWaitlist: (courseId: string) => void;
  onEnroll: (courseId: string) => void;
}

export function HomePage({ onNavigate, onWaitlist, onEnroll }: HomePageProps) {
  const { siteSettings, courses, cohorts } = useFoundry();

  const publishedCourses = useMemo(
    () => [...courses].filter((c) => c.published).sort((a, b) => a.sort_order - b.sort_order),
    [courses]
  );

  const publishedLessons = useMemo(
    () => publishedCourses.filter((c) => c.free_lesson?.is_published),
    [publishedCourses]
  );

  return (
    <div>
      {/* HERO SECTION */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-10 pb-12 md:pt-20 md:pb-20">
        <div className="max-w-4xl mx-auto text-center">
          <HeroEntrance delay={0.02} y={10}>
            <p className="text-xs font-mono tracking-wider text-[#D4FF3A] mb-4 sm:mb-5">FOUNDRY BY IVO</p>
          </HeroEntrance>

          <HeroEntrance delay={0.08} y={14}>
            <h1 className="font-display text-[clamp(2rem,6vw,4.35rem)] font-bold tracking-tight leading-[1.06] sm:leading-[1.04] text-white [text-wrap:balance] mb-5 sm:mb-6">
              {siteSettings.tagline}
            </h1>
          </HeroEntrance>

          <HeroEntrance delay={0.14} y={12}>
            <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed max-w-2xl mx-auto mb-8 sm:mb-9">
              Practical courses in AI, web development, and workflow automation for architects who
              want to ship real digital work—not just collect certificates.
            </p>
          </HeroEntrance>

          <HeroEntrance delay={0.2} y={10}>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-3 sm:gap-4 max-w-sm sm:max-w-none mx-auto">
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-3 pl-5 sm:pl-6 pr-2 py-2 min-h-[48px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-all duration-150 hover:-translate-y-0.5 cursor-pointer whitespace-normal sm:whitespace-nowrap"
              >
                <span>Explore All Courses</span>
                <span className="w-8 h-8 rounded-full bg-[#222320] text-white flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] text-sm font-medium rounded-full bg-[#292B27] border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-white transition-all duration-150 hover:-translate-y-0.5 cursor-pointer whitespace-normal sm:whitespace-nowrap"
              >
                Watch Free Lessons →
              </button>
            </div>
          </HeroEntrance>
        </div>
      </section>

      {/* PHILOSOPHY SECTION */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24 border-t border-[#353734]">
        <DraftReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-6">
              <p className="text-xs font-mono text-[#D4FF3A] mb-3">Philosophy</p>
              <h2 className="font-display text-2xl sm:text-3xl md:text-5xl font-semibold tracking-tight text-white [text-wrap:balance] mb-4 sm:mb-5">
                Becoming digitally capable—not just faster at CAD.
              </h2>
              <p className="text-base text-[#A2A6A0] leading-relaxed">
                Traditional architectural education teaches you how to draft and model in AutoCAD,
                Revit, or SketchUp. It rarely teaches you how to publish your work on the open web,
                direct AI without producing generic templates, or build automated workflows for
                practice.
              </p>
            </div>

            <div className="relative overflow-hidden lg:col-span-6 bg-[#2A2F1E] border border-[#D4FF3A]/45 rounded-2xl sm:rounded-3xl p-6 sm:p-8 md:p-10">
              <SurfaceDitherPattern variant="dark" />
              <div className="relative z-10">
                <p className="text-xs font-mono text-[#D4FF3A] mb-3">Core Principle</p>
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-white mb-3 sm:mb-4">
                  Every Foundry course produces a working deliverable.
                </h3>
                <p className="text-sm sm:text-base text-[#DFE2E2] leading-relaxed">
                  You don&apos;t leave with only a certificate. You leave with a live custom-domain
                  website, a documented AI workflow, or a working script you can demonstrate.
                </p>
              </div>
            </div>
          </div>
        </DraftReveal>
      </section>

      {/* ALL COURSES ACADEMY CATALOG */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24 border-t border-[#353734]">
        <DraftReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-mono text-[#D4FF3A] mb-3">
                {publishedCourses.length <= 1
                  ? 'Courses'
                  : `Courses · ${publishedCourses.length} Tracks`}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl md:text-5xl font-semibold tracking-tight text-white [text-wrap:balance]">
                Every track ends with a working deliverable.
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="text-sm font-medium text-[#D4FF3A] hover:underline underline-offset-4 cursor-pointer self-start md:self-auto whitespace-nowrap"
            >
              View All Courses →
            </button>
          </div>
        </DraftReveal>

        <DraftStagger
          className={
            publishedCourses.length <= 1
              ? 'grid grid-cols-1 gap-6'
              : publishedCourses.length === 2
                ? 'grid grid-cols-1 md:grid-cols-2 gap-6'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
          }
        >
          {publishedCourses.map((course, idx) => {
            const cohort = resolveCourseCohort(course, cohorts);
            const seatsCopy = getLiveSeatsCopy(course, cohort);
            const imgSrc = resolveCourseCoverImage(course.cover_image_url, idx);
            const isSoldOut =
              course.delivery_mode === 'live_cohort' &&
              (course.status === 'early_bird' || course.status === 'standard') &&
              Boolean(cohort && (cohort.status === 'full' || cohort.seatsLeft <= 0));
            const isHighlighted =
              !isSoldOut && (course.status === 'early_bird' || course.status === 'standard');
            const isSingle = publishedCourses.length === 1;
            const earlyBirdActive =
              course.status === 'early_bird' &&
              Boolean(course.pricing.ngn_early_bird?.trim()) &&
              (!cohort ||
                (cohort.earlyBird?.active !== false && (cohort.earlyBird?.seatsLeft ?? 1) > 0));
            return (
              <DraftStaggerItem key={course.id}>
                <motion.article
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                  className={`bg-[#292B27] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-7 border transition-colors ${
                    isHighlighted
                      ? 'border-[#D4FF3A]/55 hover:border-[#D4FF3A]'
                      : 'border-[#353734] hover:border-[#52554E]'
                  } ${
                    isSingle
                      ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center'
                      : 'flex flex-col justify-between h-full'
                  }`}
                >
                  <div
                    className={
                      isSingle
                        ? 'lg:col-span-5 overflow-hidden rounded-2xl border border-[#353734] bg-[#222320]'
                        : 'overflow-hidden rounded-2xl border border-[#353734] bg-[#222320] mb-5'
                    }
                  >
                  <img
                    src={imgSrc}
                    alt={course.title}
                    referrerPolicy="no-referrer"
                    className={`w-full object-cover ${
                      isSingle ? 'aspect-[4/3]' : 'aspect-[16/10]'
                    }`}
                  />
                </div>

                <div
                  className={
                    isSingle
                      ? 'lg:col-span-7 flex flex-col justify-between'
                      : 'flex-1 flex flex-col justify-between'
                  }
                >
                  <div>
                    <p className="text-[11px] font-mono text-[#D4FF3A] mb-2 tabular-nums">
                      {getCourseStatusBadge(course, cohort)}
                    </p>

                    <h3 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
                      {course.title}
                    </h3>

                    <p className="text-sm md:text-base text-[#DFE2E2] leading-relaxed mb-4">
                      {course.subtitle}
                    </p>

                    <p className="text-xs font-mono text-[#A2A6A0] mb-4 tabular-nums">
                      {course.duration_label} · {course.format_label} · {course.track}
                      {seatsCopy ? ` · ${seatsCopy}` : ''}
                    </p>

                    {course.pricing.is_announced && (
                      <p className="text-xs font-mono text-[#DFE2E2] mb-4 tabular-nums">
                        {earlyBirdActive
                          ? `${course.pricing.ngn_early_bird} Early-Bird · ${course.pricing.ngn_standard} Standard (${course.pricing.usd_standard})`
                          : `${course.pricing.ngn_standard} (${course.pricing.usd_standard})`}
                      </p>
                    )}

                    {course.deliverables.length > 0 && (
                      <div className="divide-y divide-[#353734] border-t border-[#353734] mb-5">
                        {course.deliverables.slice(0, 3).map((deliv, i) => (
                          <div key={deliv.title} className="py-2 flex items-baseline gap-2.5 text-xs">
                            <span className="font-mono text-[#D4FF3A] tabular-nums shrink-0">
                              0{i + 1}
                            </span>
                            <span className="text-[#DFE2E2]">{deliv.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#353734] flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center justify-between gap-3 sm:gap-4">
                    <DynamicCourseCta
                      course={course}
                      cohort={cohort}
                      variant="card"
                      onWaitlist={onWaitlist}
                      onEnroll={onEnroll}
                      onOpenLesson={(lessonSlug) => onNavigate('lesson', { lessonSlug })}
                      onOpenLessonsHub={() => onNavigate('lessons')}
                    />

                    {course.has_detail_page && (
                      <button
                        type="button"
                        onClick={() => onNavigate('course', { courseSlug: course.slug })}
                        className="text-xs font-medium text-[#DFE2E2] hover:text-[#D4FF3A] transition-colors cursor-pointer py-1"
                      >
                        View Syllabus →
                      </button>
                    )}
                  </div>
                  </div>
                </motion.article>
              </DraftStaggerItem>
            );
          })}
        </DraftStagger>
      </section>

      {/* FREE LESSONS CALLOUT */}
      {publishedLessons.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24 border-t border-[#353734]">
          <DraftReveal>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-8 sm:mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-mono text-[#D4FF3A] mb-3">
                  Free Lessons · {publishedLessons[0].free_lesson.badge}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl md:text-5xl font-semibold tracking-tight text-white [text-wrap:balance] mb-3">
                  {publishedLessons[0].free_lesson.title}
                </h2>
                <p className="text-base text-[#A2A6A0] leading-relaxed">
                  {publishedLessons[0].free_lesson.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="text-sm font-medium text-[#D4FF3A] hover:underline underline-offset-4 cursor-pointer self-start md:self-auto whitespace-nowrap"
              >
                Browse All Free Lessons →
              </button>
            </div>
          </DraftReveal>

          <DraftReveal delay={0.08}>
            <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#353734] flex items-center justify-between gap-3 sm:gap-4 bg-[#222320]/60">
              <div className="flex items-center gap-2 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#353734]" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#353734]" aria-hidden="true" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#353734]" aria-hidden="true" />
              </div>
              <span className="hidden sm:inline text-xs font-mono text-[#A2A6A0] truncate">
                foundry.ivostudio.com.ng/lessons/{publishedLessons[0].free_lesson.slug}
              </span>
              {safeExternalHref(publishedLessons[0].free_lesson.checklist_download_url) ? (
                <a
                  href={safeExternalHref(publishedLessons[0].free_lesson.checklist_download_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-[#D4FF3A] hover:underline shrink-0"
                >
                  Download Checklist ↓
                </a>
              ) : publishedLessons[0].free_lesson.slug === 'spot-and-fix-ai-slop' ? (
                <button
                  type="button"
                  onClick={downloadAiSlopChecklist}
                  className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer shrink-0"
                >
                  Download Checklist ↓
                </button>
              ) : (
                <span className="text-xs font-mono text-[#A2A6A0] shrink-0">
                  {publishedLessons[0].free_lesson.duration}
                </span>
              )}
            </div>

            <div className="relative">
              <img
                src={
                  publishedLessons[0].free_lesson.slug === 'spot-and-fix-ai-slop'
                    ? STUDIO_IMAGES.lessonSlopComparison
                    : resolveCourseCoverImage(publishedLessons[0].cover_image_url, 0)
                }
                alt={publishedLessons[0].free_lesson.title}
                referrerPolicy="no-referrer"
                className="w-full min-h-[220px] sm:min-h-0 aspect-[16/9] max-h-[520px] object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#222320] via-[#222320]/40 to-transparent flex flex-col items-center justify-end p-4 sm:p-6 md:p-10 text-center">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate('lesson', { lessonSlug: publishedLessons[0].free_lesson.slug })
                  }
                  className="inline-flex items-center justify-center gap-2.5 px-5 sm:px-7 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Watch Free Lesson ({publishedLessons[0].free_lesson.duration}) →</span>
                </button>
              </div>
            </div>
          </div>
          </DraftReveal>
        </section>
      )}

      {/* ECOSYSTEM ROADMAP */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-16 md:py-24 border-t border-[#353734]">
        <DraftReveal>
          <div className="max-w-3xl mb-8 sm:mb-12">
            <p className="text-xs font-mono text-[#D4FF3A] mb-3">Ecosystem</p>
            <h2 className="font-display text-2xl sm:text-3xl md:text-5xl font-semibold tracking-tight text-white [text-wrap:balance]">
              An ecosystem built for modern architectural practice.
            </h2>
          </div>
        </DraftReveal>

        <DraftStagger className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <DraftStaggerItem>
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
              className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl p-5 sm:p-7 flex flex-col justify-between min-h-[190px] sm:min-h-[210px] h-full"
            >
              <div className="flex items-center justify-between mb-6">
                <span className="font-mono text-xs text-[#D4FF3A]">
                  {siteSettings.ecosystem.learn_status}
                </span>
                <span className="w-9 h-9 rounded-full bg-[#D4FF3A] text-[#222320] flex items-center justify-center">
                  <Compass className="w-4 h-4" />
                </span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold text-white mb-2">
                  Foundry Learn
                </h3>
                <p className="text-sm text-[#A2A6A0] leading-relaxed">
                  Structured courses and learning paths in web portfolios, AI workflows, and
                  automation.
                </p>
              </div>
            </motion.div>
          </DraftStaggerItem>

          <DraftStaggerItem>
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
              className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl p-5 sm:p-7 flex flex-col justify-between min-h-[190px] sm:min-h-[210px] h-full"
            >
              <div className="flex items-center justify-between mb-6">
                <span className="font-mono text-xs text-[#D4FF3A]">
                  {siteSettings.ecosystem.community_status}
                </span>
                <span className="w-9 h-9 rounded-full bg-[#222320] border border-[#353734] text-[#D4FF3A] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold text-white mb-2">
                  Foundry Community
                </h3>
                <p className="text-sm text-[#A2A6A0] leading-relaxed">
                  A free peer space for architecture students and professionals building with
                  technology.
                </p>
              </div>
            </motion.div>
          </DraftStaggerItem>

          <DraftStaggerItem>
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
              className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl p-5 sm:p-7 flex flex-col justify-between min-h-[190px] sm:min-h-[210px] h-full"
            >
              <div className="flex items-center justify-between mb-6">
                <span className="font-mono text-xs text-[#A2A6A0]">
                  {siteSettings.ecosystem.labs_status}
                </span>
                <span className="w-9 h-9 rounded-full bg-[#222320] border border-[#353734] text-[#A2A6A0] flex items-center justify-center">
                  <Code2 className="w-4 h-4" />
                </span>
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold text-white mb-2">
                  Foundry Labs &amp; Tools
                </h3>
                <p className="text-sm text-[#A2A6A0] leading-relaxed">
                  Practical experiments, starter templates, and digital tools built for studios.
                </p>
              </div>
            </motion.div>
          </DraftStaggerItem>
        </DraftStagger>
      </section>

      {/* VIBRANT LIME MULTI-COURSE BOTTOM CALLOUT */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-4 pb-8">
        <DraftReveal>
          <div className="relative overflow-hidden bg-[#D4FF3A] text-[#222320] rounded-2xl sm:rounded-3xl p-6 sm:p-8 md:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
            <SurfaceDitherPattern variant="lime" />
            <div className="relative z-10 max-w-2xl">
              <p className="text-xs font-mono text-[#222320]/80 font-medium mb-3 tabular-nums">
                FOUNDRY BY IVO · {siteSettings.current_year}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight mb-3 [text-wrap:balance]">
                Build digital skills that ship real work.
              </h2>
              <p className="text-sm md:text-base text-[#222320]/85 leading-relaxed">
                Explore live cohorts and practical tracks across web portfolios, AI studio
                workflows, and architectural automation.
              </p>
            </div>
            <div className="relative z-10 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5 shrink-0 w-full lg:w-auto">
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[44px] text-sm font-semibold rounded-full bg-[#222320] text-white hover:bg-black transition-all duration-150 hover:-translate-y-0.5 cursor-pointer whitespace-normal sm:whitespace-nowrap"
              >
                <span>Explore All Courses</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              {safeExternalHref(siteSettings.community_url) ? (
                <a
                  href={safeExternalHref(siteSettings.community_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[44px] text-sm font-semibold rounded-full border border-[#222320]/30 text-[#222320] hover:border-[#222320] transition-colors whitespace-normal sm:whitespace-nowrap"
                >
                  Join Free Community →
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('community')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[44px] text-sm font-semibold rounded-full border border-[#222320]/30 text-[#222320] hover:border-[#222320] transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap"
                >
                  Visit Community →
                </button>
              )}
            </div>
          </div>
        </DraftReveal>
      </section>
    </div>
  );
}
