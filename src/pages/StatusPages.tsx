import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Download, Play } from 'lucide-react';
import { useFoundry } from '../context/FoundryContext';
import { resolveCourseCohort } from '../types/foundry';
import { downloadAiSlopChecklist } from '../utils/checklistDownload';
import { safeExternalHref } from '../utils/url';
import type { AppRoute } from '../components/Layout';

function extractCourseParam(): string {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch = searchParams.get('course');
    if (fromSearch && fromSearch.trim()) return fromSearch.trim();

    const hashQuery = window.location.hash.split('?')[1];
    if (hashQuery) {
      const hashParams = new URLSearchParams(hashQuery);
      const fromHash = hashParams.get('course');
      if (fromHash && fromHash.trim()) return fromHash.trim();
    }
  } catch {
    // Ignore malformed query strings
  }
  return '';
}

interface WaitlistThankYouPageProps {
  courseSlug?: string;
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
}

export function WaitlistThankYouPage({ courseSlug, onNavigate }: WaitlistThankYouPageProps) {
  const { courses, cohorts, featuredCourse, featuredCohort } = useFoundry();
  const targetCourseKey = courseSlug || extractCourseParam();
  const activeCourse =
    (targetCourseKey
      ? courses.find((c) => c.slug === targetCourseKey || c.id === targetCourseKey)
      : undefined) || featuredCourse;
  const activeCohort = resolveCourseCohort(activeCourse, cohorts) || featuredCohort;

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">
          Waitlist confirmed · {activeCourse.title}
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          You&apos;re on the list!
        </h1>
        <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-8">
          Waitlist members receive priority early-bird access and the private Selar checkout link
          when registration opens on{' '}
          <span className="text-white font-medium">{activeCohort.earlyBird.opens}</span> ahead of{' '}
          <span className="text-white font-medium">{activeCourse.date_range}</span>.
        </p>

        <div className="bg-[#222320] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 mb-8">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Included now</p>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            Free breakdown: {activeCourse.free_lesson.title}
          </h2>
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={() =>
                activeCourse.free_lesson?.is_published
                  ? onNavigate('lesson', { lessonSlug: activeCourse.free_lesson.slug })
                  : onNavigate('lessons')
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              {activeCourse.free_lesson?.is_published ? 'Watch Free Lesson' : 'Browse Free Lessons'}
            </button>
            {safeExternalHref(activeCourse.free_lesson?.checklist_download_url) ? (
              <a
                href={safeExternalHref(activeCourse.free_lesson.checklist_download_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium rounded-full border border-[#353734] bg-[#292B27] text-[#DFE2E2] hover:border-white transition-colors"
              >
                <Download className="w-4 h-4 text-[#D4FF3A] shrink-0" />
                Download Checklist ↓
              </a>
            ) : activeCourse.free_lesson?.slug === 'spot-and-fix-ai-slop' ? (
              <button
                type="button"
                onClick={downloadAiSlopChecklist}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium rounded-full border border-[#353734] bg-[#292B27] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#D4FF3A] shrink-0" />
                Download Checklist ↓
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#353734] text-sm">
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="font-medium text-[#D4FF3A] hover:underline underline-offset-4 cursor-pointer"
          >
            Enter the Foundry community portal →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('course', { courseSlug: activeCourse.slug })}
            className="text-[#A2A6A0] hover:text-white cursor-pointer"
          >
            Back to {activeCourse.title}
          </button>
        </div>
      </div>
    </div>
  );
}

interface OnboardingPageProps {
  courseSlug?: string;
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
}

export function OnboardingPage({ courseSlug, onNavigate }: OnboardingPageProps) {
  const { courses, cohorts, featuredCourse, featuredCohort } = useFoundry();

  const queryCourseKey = courseSlug || extractCourseParam();
  const activeCourse =
    (queryCourseKey
      ? courses.find((c) => c.slug === queryCourseKey || c.id === queryCourseKey)
      : undefined) || featuredCourse;
  const activeCohort = resolveCourseCohort(activeCourse, cohorts) || featuredCohort;

  const stepsStorageKey = `foundry_onboarding_steps_v1_${activeCohort.id}`;
  const [completedSteps, setCompletedSteps] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(stepsStorageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(stepsStorageKey);
      setCompletedSteps(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setCompletedSteps([]);
    }
  }, [stepsStorageKey]);

  const toggleStep = (stepId: string) => {
    const next = completedSteps.includes(stepId)
      ? completedSteps.filter((id) => id !== stepId)
      : [...completedSteps, stepId];
    setCompletedSteps(next);
    try {
      window.localStorage.setItem(stepsStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const steps = [
    {
      id: 'step-group',
      number: '01',
      title: 'Join the enrolled course group from your Selar receipt',
      detail:
        'Open your Selar purchase confirmation email or receipt page to access the official enrolled course group invite link.',
    },
    {
      id: 'step-projects',
      number: '02',
      title: 'Gather 4 to 6 projects with your drawings and renders, and write a short bio',
      detail:
        'Organize high-resolution floorplans, sections, renders, and a 3-sentence bio in one folder.',
    },
    {
      id: 'step-accounts',
      number: '03',
      title: 'Create free Google and GitHub accounts',
      detail: 'You will connect Google AI Studio, GitHub, and Firebase on Day 4.',
    },
  ];

  const isSelfPaced =
    activeCourse.delivery_mode === 'self_paced' || activeCourse.status === 'self_paced';

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-10 sm:py-16 md:py-24">
      <div className="bg-[#292B27] border border-[#D4FF3A]/45 rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3 tabular-nums">
          {activeCourse.title} · {isSelfPaced ? 'Self-Paced' : `Cohort ${activeCourse.cohort_number ?? 1}`} ·{' '}
          {activeCourse.date_range} · Course Onboarding
        </p>
        <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white mb-4 [text-wrap:balance]">
          Welcome to Foundry by IVO. Prepare for Day 1.
        </h1>

        <div className="mb-6 rounded-2xl border border-[#353734] bg-[#222320] p-4 sm:p-5 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-[#D4FF3A] mt-0.5 shrink-0" />
          <div className="text-xs sm:text-sm text-[#DFE2E2] leading-relaxed space-y-1">
            <p className="font-medium text-white">
              Your enrolled cohort invite link is delivered directly via Selar.
            </p>
            <p className="text-[#A2A6A0]">
              Check your Selar receipt email for your private cohort WhatsApp group and course
              materials, then work through the pre-work checklist below.
            </p>
          </div>
        </div>

        <p className="text-base md:text-lg text-[#A2A6A0] mb-8 tabular-nums">
          Complete these three steps before {activeCourse.date_range}:
        </p>

        <div className="divide-y divide-[#353734] border-t border-b border-[#353734] mb-8">
          {steps.map((step) => {
            const done = completedSteps.includes(step.id);
            return (
              <div key={step.id} className="py-5 flex items-start gap-4">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={done}
                  aria-label={step.title}
                  onClick={() => toggleStep(step.id)}
                  className={`w-6 h-6 mt-0.5 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    done
                      ? 'bg-[#D4FF3A] border-[#D4FF3A] text-[#222320]'
                      : 'bg-[#222320] border-[#353734] hover:border-[#D4FF3A]'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                </button>
                <div className="flex-1">
                  <p className="font-mono text-xs text-[#D4FF3A] mb-1 tabular-nums">
                    Step {step.number}
                  </p>
                  <h2 className="font-display text-base md:text-lg font-semibold text-white mb-1">
                    {step.title}
                  </h2>
                  <p className="text-sm text-[#A2A6A0] leading-relaxed">{step.detail}</p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-sm md:text-base text-[#DFE2E2] mb-8 tabular-nums">
          Course schedule: <strong className="text-white">{activeCourse.date_range}</strong>. Your
          first live session link will be shared inside the enrolled course group.
        </p>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
          >
            Open Foundry Community Portal
          </button>
          <button
            type="button"
            onClick={() => onNavigate('course', { courseSlug: activeCourse.slug })}
            className="w-full sm:w-auto min-h-[44px] px-5 py-3 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
          >
            Review curriculum &amp; schedule
          </button>
        </div>
      </div>
    </div>
  );
}

interface NotFoundPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 sm:py-24">
      <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-6 sm:p-10 md:p-12 space-y-5">
        <p className="text-xs font-mono text-[#D4FF3A]">404 · Page Not Found</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
          That page isn&apos;t in the Foundry index.
        </h1>
        <p className="text-sm sm:text-base text-[#A2A6A0] leading-relaxed max-w-xl">
          The link may have moved or contains a typo. Explore active courses, watch free lessons, or
          return to the homepage.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('courses')}
            className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
          >
            Explore Courses →
          </button>
          <button
            type="button"
            onClick={() => onNavigate('lessons')}
            className="px-5 py-3 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-[#D4FF3A] transition-colors cursor-pointer"
          >
            Free Lessons
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-4 py-3 text-sm font-medium text-[#A2A6A0] hover:text-white transition-colors cursor-pointer"
          >
            Back to Homepage
          </button>
        </div>
      </div>
    </div>
  );
}
