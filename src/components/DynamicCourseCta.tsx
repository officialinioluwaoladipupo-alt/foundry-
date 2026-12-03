import { ArrowUpRight } from 'lucide-react';
import { getDynamicCtaCopy, type CourseDocument } from '../types/foundry';

interface DynamicCourseCtaProps {
  course: CourseDocument;
  variant?: 'hero' | 'card' | 'inline' | 'limeBanner';
  onWaitlist: (courseId: string) => void;
  onEnroll: (courseId: string) => void;
  onOpenLesson: (lessonSlug: string) => void;
  onOpenLessonsHub: () => void;
}

function isExternalUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export function DynamicCourseCta({
  course,
  variant = 'hero',
  onWaitlist,
  onEnroll,
  onOpenLesson,
  onOpenLessonsHub,
}: DynamicCourseCtaProps) {
  const cta = getDynamicCtaCopy(course);

  const hasPublishedLesson = Boolean(course.free_lesson?.is_published);
  const secondaryLabel =
    cta.secondaryRoute === 'lesson' && !hasPublishedLesson
      ? 'Browse Free Lessons →'
      : cta.secondaryLabel;

  const handlePrimaryClick = () => {
    if (cta.primaryActionType === 'waitlist' || cta.primaryActionType === 'closed_waitlist') {
      onWaitlist(course.id);
    } else {
      onEnroll(course.id);
    }
  };

  const handleSecondaryClick = () => {
    if (cta.secondaryRoute === 'lesson') {
      if (hasPublishedLesson) {
        onOpenLesson(course.free_lesson.slug);
      } else {
        onOpenLessonsHub();
      }
    } else if (cta.secondaryRoute === 'lessons') {
      onOpenLessonsHub();
    } else {
      onEnroll(course.id);
    }
  };

  const primaryClass =
    variant === 'limeBanner'
      ? 'inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold rounded-full bg-[#222320] text-white hover:bg-black transition-colors cursor-pointer whitespace-nowrap'
      : variant === 'card'
        ? 'inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer whitespace-nowrap'
        : 'inline-flex items-center gap-3 pl-6 pr-2 py-2 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer whitespace-nowrap';

  const secondaryClass =
    variant === 'limeBanner'
      ? 'inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-full border border-[#222320]/30 text-[#222320] hover:border-[#222320] transition-colors cursor-pointer whitespace-nowrap'
      : variant === 'card'
        ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#DFE2E2] hover:text-[#D4FF3A] transition-colors cursor-pointer whitespace-nowrap'
        : 'inline-flex items-center gap-2 px-6 py-3 text-sm font-medium rounded-full bg-[#292B27] border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-white transition-colors cursor-pointer whitespace-nowrap';

  return (
    <div className={variant === 'card' ? 'space-y-3' : 'space-y-3.5'}>
      <div
        className={`flex flex-wrap items-center gap-3.5 ${
          variant === 'hero' ? '' : ''
        }`}
      >
        {isExternalUrl(cta.primaryExternalUrl) ? (
          <a
            href={cta.primaryExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={primaryClass}
          >
            <span>{cta.primaryLabel}</span>
            {variant === 'hero' && (
              <span className="w-8 h-8 rounded-full bg-[#222320] text-white flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            )}
          </a>
        ) : (
          <button type="button" onClick={handlePrimaryClick} className={primaryClass}>
            <span>{cta.primaryLabel}</span>
            {variant === 'hero' && (
              <span className="w-8 h-8 rounded-full bg-[#222320] text-white flex items-center justify-center">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            )}
          </button>
        )}

        {variant !== 'card' && (
          <>
            {isExternalUrl(cta.secondaryExternalUrl) ? (
              <a
                href={cta.secondaryExternalUrl}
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
          <span>{cta.microCopy}</span>
          {cta.internationalLabel && (
            <>
              <span aria-hidden="true">·</span>
              {isExternalUrl(cta.internationalUrl) ? (
                <a
                  href={cta.internationalUrl}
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
              ) : (
                <button
                  type="button"
                  onClick={() => onEnroll(course.id)}
                  className={
                    variant === 'limeBanner'
                      ? 'underline font-semibold text-[#222320] cursor-pointer'
                      : 'underline text-[#D4FF3A] cursor-pointer'
                  }
                >
                  {cta.internationalLabel}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
