import { useMemo } from 'react';
import { motion } from 'motion/react';
import { DynamicCourseCta } from '../components/DynamicCourseCta';
import {
  DraftStagger,
  DraftStaggerItem,
  EASE_ARCHITECTURAL,
  HeroEntrance,
} from '../components/MotionPrimitives';
import { useFoundry } from '../context/FoundryContext';
import type { CourseDocument } from '../types/foundry';
import type { AppRoute } from '../components/Layout';

interface CoursesPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
  onWaitlist: (courseId: string) => void;
  onEnroll: (courseId: string) => void;
}

const COURSE_IMAGES = [
  '/src/assets/images/course_portfolio_showcase_1796278183056.jpg',
  '/src/assets/images/lesson_slop_comparison_1796278182741.jpg',
  '/src/assets/images/community_crit_session_1796278182033.jpg',
];

function resolveCourseImage(coverUrl: string | undefined, idx: number): string {
  const trimmed = (coverUrl || '').trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return COURSE_IMAGES[idx % COURSE_IMAGES.length];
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
  const { courses } = useFoundry();

  const orderedCourses = useMemo(
    () => [...courses].filter((c) => c.published).sort((a, b) => a.sort_order - b.sort_order),
    [courses]
  );

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 md:py-20">
      {/* Header */}
      <HeroEntrance className="max-w-3xl pb-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">Courses Directory</p>
        <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-white [text-wrap:balance] mb-4">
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
          const statusLabel = getDirectoryStatusLabel(course);
          const isHighlighted = course.status === 'early_bird' || course.status === 'standard';
          const imgSrc = resolveCourseImage(course.cover_image_url, idx);

          return (
            <DraftStaggerItem key={course.id}>
              <motion.article
                whileHover={{ y: -3 }}
                transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                className={`bg-[#292B27] rounded-3xl p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center border transition-colors ${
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
                  </div>

                  <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
                    {course.title}
                  </h2>

                  <p className="text-base text-[#DFE2E2] leading-relaxed mb-4">
                    {course.subtitle}
                  </p>

                  {course.pricing.is_announced && (
                    <p className="text-sm font-mono text-[#A2A6A0] tabular-nums">
                      {course.pricing.ngn_early_bird} Early-Bird / {course.pricing.ngn_standard}{' '}
                      Standard ({course.pricing.usd_standard} International)
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-[#353734] flex flex-wrap items-center justify-between gap-4">
                  <DynamicCourseCta
                    course={course}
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
                      className="text-sm font-medium text-[#DFE2E2] hover:text-[#D4FF3A] transition-colors cursor-pointer whitespace-nowrap"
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
