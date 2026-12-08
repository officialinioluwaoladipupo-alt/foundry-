import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { getDynamicCtaCopy, type Cohort, type CourseDocument } from '../types/foundry';
import { safeExternalHref } from '../utils/url';

interface DynamicCourseCtaProps {
  course: CourseDocument;
  cohort?: Cohort;
  variant?: 'hero' | 'card' | 'inline' | 'limeBanner';
  onWaitlist: (courseId: string) => void;
  onOpenLesson: (lessonSlug: string) => void;
  onOpenLessonsHub: () => void;
  secondaryOverride?: {
    label: string;
    onClick: () => void;
  };
}

export function DynamicCourseCta({
  course,
  cohort,
  variant = 'hero',
  onWaitlist,
  onOpenLesson,
  onOpenLessonsHub,
  secondaryOverride,
}: DynamicCourseCtaProps) {
  const cta = getDynamicCtaCopy(course, cohort);

  const hasPublishedLesson = Boolean(course.free_lesson?.is_published);
  const secondaryLabel = secondaryOverride
    ? secondaryOverride.label
    : cta.secondaryRoute === 'lesson' && !hasPublishedLesson
      ? 'Browse Free Lessons →'
      : cta.secondaryLabel;

  const isWaitlistAction =
    cta.primaryActionType === 'waitlist' || cta.primaryActionType === 'closed_waitlist';
  const selarHref = !isWaitlistAction ? safeExternalHref(cta.primaryExternalUrl) : undefined;
  const internationalHref = safeExternalHref(cta.internationalUrl);
  const secondaryHref = secondaryOverride ? undefined : safeExternalHref(cta.secondaryExternalUrl);

  const handleSecondaryClick = () => {
    if (secondaryOverride) {
      secondaryOverride.onClick();
      return;
    }
    if (cta.secondaryRoute === 'lesson') {
      if (hasPublishedLesson) {
        onOpenLesson(course.free_lesson.slug);
      } else {
        onOpenLessonsHub();
      }
    } else {
      onOpenLessonsHub();
    }
  };

  const primaryClass =
    variant === 'limeBanner'
      ? 'w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 sm:px-6 py-3.5 text-sm font-semibold rounded-full bg-[#222320] text-white hover:bg-black transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap'
      : variant === 'card'
        ? 'w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap'
        : 'w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-3 pl-5 sm:pl-6 pr-2 py-2 min-h-[48px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer text-left sm:text-center whitespace-normal sm:whitespace-nowrap';

  const secondaryClass =
    variant === 'limeBanner'
      ? 'w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-full border border-[#222320]/30 text-[#222320] hover:border-[#222320] transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap'
      : variant === 'card'
        ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#DFE2E2] hover:text-[#D4FF3A] transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap'
        : 'w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-medium rounded-full bg-[#292B27] border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-white transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap';

  const cohortNum = course.cohort_number ?? 1;
  const fallbackWaitlistLabel =
    cta.primaryActionType === 'self_paced'
      ? 'Join Release Waitlist'
      : `Join Cohort ${cohortNum} Waitlist`;

  return (
    <div className={variant === 'card' ? 'w-full sm:w-auto space-y-3' : 'space-y-3.5'}>
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5">
        {selarHref ? (
          <a
            href={selarHref}
            target="_blank"
            rel="noopener noreferrer"
            className={primaryClass}
          >
            <span>{cta.primaryLabel}</span>
            {variant === 'hero' ? (
              <span className="w-8 h-8 rounded-full bg-[#222320] text-white flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            ) : (
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            )}
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onWaitlist(course.id)}
            className={primaryClass}
          >
            <span>{isWaitlistAction ? cta.primaryLabel : fallbackWaitlistLabel}</span>
            {variant === 'hero' && (
              <span className="w-8 h-8 rounded-full bg-[#222320] text-white flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            )}
          </button>
        )}

        {variant !== 'card' && (
          <>
            {secondaryHref ? (
              <a
                href={secondaryHref}
                target="_blank"
                rel="noopener noreferrer"
                className={secondaryClass}
              >
                {secondaryLabel}
              </a>
            ) : (
              <button type="button" onClick={handleSecondaryClick} className={secondaryClass}>
                {secondaryLabel}
              </button>
            )}
          </>
        )}
      </div>

      {variant !== 'card' && (
        <div
          className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-relaxed ${
            variant === 'limeBanner' ? 'text-[#222320]/80' : 'text-[#A2A6A0]'
          }`}
        >
          <span>
            {!isWaitlistAction && !selarHref
              ? 'Selar checkout opens soon. Join the waitlist for priority link access.'
              : cta.microCopy}
          </span>
          {cta.internationalLabel && internationalHref && (
            <>
              <span aria-hidden="true">·</span>
              <a
                href={internationalHref}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  variant === 'limeBanner'
                    ? 'underline font-semibold text-[#222320]'
                    : 'underline text-[#D4FF3A]'
                }
              >
                {cta.internationalLabel}
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}
