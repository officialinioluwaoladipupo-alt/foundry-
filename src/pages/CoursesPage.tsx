import { useMemo } from 'react';
import { motion } from 'motion/react';
import { resolveCourseCoverImage } from '../assets/studioAssets';
import { DynamicCourseCta } from '../components/DynamicCourseCta';
import {
  DraftStagger,
  DraftStaggerItem,
  EASE_ARCHITECTURAL,
  HeroEntrance,
} from '../components/MotionPrimitives';
import { useFoundry } from '../context/FoundryContext';
import {
  getLiveSeatsCopy,
  resolveCourseCohort,
  type CourseDocument,
} from '../types/foundry';
import type { AppRoute } from '../components/Layout';

interface CoursesPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
  onWaitlist: (courseId: string) => void;
  onEnroll: (courseId: string) => void;
}

function getDirectoryStatusLabel(course: CourseDocument): string {
  if (course.delivery_mode === 'self_paced' || course.status === 'self_paced') {
    return 'Self-Paced Edition';
  }
  if (course.cohort_number && course.date_range) {
    return `Cohort ${course.cohort_number}: ${course.date_range}`;
  }
  return `Launching ${course.launch_window}`;
}

export function CoursesPage({ onNavigate, onWaitlist, onEnroll }: CoursesPageProps) {
  const { courses, cohorts } = useFoundry();

  const orderedCourses = useMemo(
    () => [...courses].filter((c) => c.published).sort((a, b) => a.sort_order - b.sort_order),
    [courses]
  );

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-20">
      {/* Header */}
      <HeroEntrance className="max-w-3xl pb-8 sm:pb-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">Courses Directory</p>
        <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white [text-wrap:balance] mb-4">
          Digital skills with a required build.
        </h1>
        <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed">
          Courses launch one at a time. Every track ends with a live, working output you can put in
          front of employers, schools, or clients.
        </p>
      </HeroEntrance>

      {/* Dynamic Course Cards ordered by sort_order */}
      <DraftStagger className="space-y-6">
        {orderedCourses.map((course, idx) => {
          const cohort = resolveCourseCohort(course, cohorts);
          const seatsCopy = getLiveSeatsCopy(course, cohort);
          const statusLabel = getDirectoryStatusLabel(course);
          const isSoldOut =
            course.delivery_mode === 'live_cohort' &&
            (course.status === 'early_bird' || course.status === 'standard') &&
            Boolean(cohort && (cohort.status === 'full' || cohort.seatsLeft <= 0));
          const isHighlighted =
            !isSoldOut && (course.status === 'early_bird' || course.status === 'standard');
          const earlyBirdActive =
            course.status === 'early_bird' &&
            Boolean(course.pricing.ngn_early_bird?.trim()) &&
            (!cohort ||
              (cohort.earlyBird?.active !== false && (cohort.earlyBird?.seatsLeft ?? 1) > 0));
          const imgSrc = resolveCourseCoverImage(course.cover_image_url, idx);

          return (
            <DraftStaggerItem key={course.id}>
              <motion.article
                whileHover={{ y: -3 }}
                transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                className={`bg-[#292B27] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-center border transition-colors ${
                  isHighlighted
                    ? 'border-[#D4FF3A]/55 hover:border-[#D4FF3A]'
                    : 'border-[#353734] hover:border-[#52554E]'
                }`}
              >
              <div className="lg:col-span-4 overflow-hidden rounded-2xl border border-[#353734] bg-[#222320]">
                <img
                  src={imgSrc}
                  alt={course.title}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover"
                />
              </div>

              <div className="lg:col-span-8 flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono mb-2.5">
                    <span className="text-[#D4FF3A] font-medium tabular-nums">{statusLabel}</span>
                    <span className="text-[#353734]" aria-hidden="true">·</span>
                    <span className="text-[#A2A6A0]">{course.track}</span>
                    {seatsCopy && (
                      <>
                        <span className="text-[#353734]" aria-hidden="true">·</span>
                        <span className="text-[#DFE2E2] tabular-nums">{seatsCopy}</span>
                      </>
                    )}
                  </div>

                  <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
                    {course.title}
                  </h2>

                  <p className="text-base text-[#DFE2E2] leading-relaxed mb-4">
                    {course.subtitle}
                  </p>

                  {course.pricing.is_announced && (
                    <p className="text-sm font-mono text-[#A2A6A0] tabular-nums">
                      {earlyBirdActive
                        ? `${course.pricing.ngn_early_bird} Early-Bird · ${course.pricing.ngn_standard} Standard (${course.pricing.usd_standard} International)`
                        : `${course.pricing.ngn_standard} Standard (${course.pricing.usd_standard} International)`}
                    </p>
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
                      className="text-sm font-medium text-[#DFE2E2] hover:text-[#D4FF3A] transition-colors cursor-pointer py-1 whitespace-nowrap"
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
    </div>
  );
}
