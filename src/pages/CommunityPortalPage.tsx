import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { STUDIO_IMAGES } from '../assets/studioAssets';
import { StudioImage } from '../components/StudioImage';
import { useFoundry } from '../context/FoundryContext';
import type { AppRoute, PolicySection } from '../components/Layout';

interface CommunityPortalPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => void;
}

interface LocalCourseChecklist {
  completedSteps: number[];
  liveProjectUrl: string;
}

const STORAGE_KEY = 'foundry_deliverable_checklists_v1';

function isExternalUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

function readLocalChecklists(): Record<string, LocalCourseChecklist> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LocalCourseChecklist>;
  } catch {
    return {};
  }
}

export function CommunityPortalPage({ onNavigate }: CommunityPortalPageProps) {
  const { siteSettings, courses, featuredCourse } = useFoundry();

  const publishedCourses = useMemo(
    () => [...courses].filter((c) => c.published).sort((a, b) => a.sort_order - b.sort_order),
    [courses]
  );

  const [selectedCourseId, setSelectedCourseId] = useState<string>(featuredCourse.id);
  const activeCourse = useMemo(
    () => publishedCourses.find((c) => c.id === selectedCourseId) || featuredCourse,
    [publishedCourses, selectedCourseId, featuredCourse]
  );

  const [savedState, setSavedState] = useState<Record<string, LocalCourseChecklist>>(() =>
    readLocalChecklists()
  );

  const currentChecklist = savedState[activeCourse.id] || {
    completedSteps: [],
    liveProjectUrl: '',
  };

  const [liveUrlInput, setLiveUrlInput] = useState(currentChecklist.liveProjectUrl);
  const [urlSavedNotice, setUrlSavedNotice] = useState(false);

  useEffect(() => {
    setLiveUrlInput(savedState[activeCourse.id]?.liveProjectUrl || '');
    setUrlSavedNotice(false);
  }, [activeCourse.id, savedState]);

  const persist = (next: Record<string, LocalCourseChecklist>) => {
    setSavedState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleStep = (stepNumber: number) => {
    const prevSteps = currentChecklist.completedSteps;
    const nextSteps = prevSteps.includes(stepNumber)
      ? prevSteps.filter((n) => n !== stepNumber)
      : [...prevSteps, stepNumber].sort((a, b) => a - b);
    persist({
      ...savedState,
      [activeCourse.id]: {
        ...currentChecklist,
        completedSteps: nextSteps,
      },
    });
  };

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    persist({
      ...savedState,
      [activeCourse.id]: {
        ...currentChecklist,
        liveProjectUrl: liveUrlInput.trim(),
      },
    });
    setUrlSavedNotice(true);
  };

  const curriculumSteps = useMemo(() => {
    return activeCourse.curriculum.flatMap((grp) => grp.items);
  }, [activeCourse.curriculum]);

  const completedCount = currentChecklist.completedSteps.length;
  const totalSteps = Math.max(1, curriculumSteps.length);
  const progressPct = Math.min(100, Math.round((completedCount / totalSteps) * 100));

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16">
      {/* Public Community Intro */}
      <section className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-10 items-stretch mb-10 sm:mb-12">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3">
            Foundry Community · Free Peer Space
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-[1.06] text-white mb-4">
            Foundry Community
          </h1>
          <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-6">
            A peer space for architecture students and architects learning AI, web building, and
            studio automation.
          </p>

          <ul className="space-y-2 text-sm text-[#DFE2E2] mb-7">
            <li>01 · Share work in progress for honest feedback</li>
            <li>02 · Troubleshoot AI prompting and deployment roadblocks</li>
            <li>03 · Get first notice on new cohorts and open-source tools</li>
          </ul>

          {isExternalUrl(siteSettings.community_url) && (
            <div className="mb-6">
              <a
                href={siteSettings.community_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors whitespace-normal sm:whitespace-nowrap text-center"
              >
                <span>Join the Free Community →</span>
              </a>
            </div>
          )}

          <p className="text-xs font-mono text-[#A2A6A0] leading-relaxed">
            House rules: be kind, share real work, disclose AI usage.{' '}
            <button
              type="button"
              onClick={() => onNavigate('policies', { policy: 'rules' })}
              className="underline text-[#D4FF3A] cursor-pointer"
            >
              Read full community rules
            </button>
          </p>
        </div>

        <div className="lg:col-span-6">
          <StudioImage
            src={STUDIO_IMAGES.communityCritSession}
            alt="Foundry by IVO cohort studio critique table"
            aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full rounded-2xl"
          />
        </div>
      </section>

      {/* Course Deliverable Checklist (Open, No Member Sign-in Required) */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-mono text-[#D4FF3A] mb-1">Course Checklist</p>
            <h2 className="font-display text-2xl font-semibold text-white">
              Deliverable Tracker
            </h2>
          </div>

          {publishedCourses.length > 1 && (
            <select
              aria-label="Select course tracker"
              value={activeCourse.id}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full sm:w-auto px-3.5 py-2.5 text-xs font-medium rounded-xl border border-[#353734] bg-[#292B27] text-[#DFE2E2] focus:border-[#D4FF3A] focus:outline-none self-start sm:self-auto"
            >
              {publishedCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          <div className="lg:col-span-8 bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8">
            <div className="pb-6 mb-6 border-b border-[#353734] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-mono text-[#A2A6A0] tabular-nums">
                  {completedCount} of {totalSteps} deliverables complete
                </p>
                <span className="text-xs font-mono text-[#D4FF3A] font-medium tabular-nums">
                  {progressPct}%
                </span>
              </div>
              <h3 className="font-display text-2xl font-semibold text-white">
                {activeCourse.title} · Deliverable Tracker
              </h3>
              <div className="h-2 w-full bg-[#222320] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D4FF3A] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="divide-y divide-[#353734]">
              {curriculumSteps.map((step, index) => {
                const stepNumber = index + 1;
                const done = currentChecklist.completedSteps.includes(stepNumber);
                return (
                  <div
                    key={`${step.step_label}-${index}`}
                    className="py-3.5 flex items-start gap-4"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      onClick={() => toggleStep(stepNumber)}
                      className={`w-5 h-5 mt-0.5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                        done
                          ? 'bg-[#D4FF3A] border-[#D4FF3A] text-[#222320]'
                          : 'bg-[#222320] border-[#353734] hover:border-[#D4FF3A]'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </button>
                    <div>
                      <p className="text-sm font-medium text-white">
                        <span className="font-mono text-xs text-[#D4FF3A] mr-2 tabular-nums">
                          {step.step_label}
                        </span>
                        {step.title}
                      </p>
                      <p className="text-xs text-[#A2A6A0] mt-0.5">{step.summary}</p>
                      {step.deliverable_output && (
                        <p className="text-[11px] font-mono text-[#DFE2E2] mt-1">
                          Output: {step.deliverable_output}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6">
              <p className="text-xs font-mono text-[#D4FF3A] mb-2">Showcase Submission</p>
              <h3 className="font-display text-lg font-semibold text-white mb-3">
                Your live project URL
              </h3>
              <form onSubmit={handleSaveUrl} className="space-y-3">
                <input
                  type="url"
                  value={liveUrlInput}
                  onChange={(e) => {
                    setLiveUrlInput(e.target.value);
                    setUrlSavedNotice(false);
                  }}
                  placeholder="https://yourproject.com"
                  className={inputClass}
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-xs font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
                >
                  Save live URL
                </button>
                {urlSavedNotice && (
                  <p className="text-xs text-[#D4FF3A]">Saved locally in this browser.</p>
                )}
              </form>
            </div>

            <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6">
              <p className="text-xs font-mono text-[#D4FF3A] mb-2">Community rules</p>
              <h3 className="font-display text-lg font-semibold text-white mb-4">
                How we work together
              </h3>
              <ul className="space-y-2 text-sm text-[#A2A6A0] leading-relaxed">
                <li>01. Be kind and respectful.</li>
                <li>02. Share real work. Say when something is AI-generated.</li>
                <li>03. Give useful feedback: say what works and what could be better.</li>
                <li>04. Keep screenshots and drafts private unless permission is given.</li>
              </ul>
            </div>

            <div className="bg-[#D4FF3A] text-[#222320] rounded-2xl p-6 space-y-4">
              <div>
                <p className="text-xs font-mono text-[#222320]/80 font-medium mb-1">
                  Foundry Learn · {publishedCourses.length} Tracks
                </p>
                <h3 className="font-display text-xl font-bold mb-2">Explore all courses</h3>
                <p className="text-sm text-[#222320]/85">
                  Browse live cohorts and practical builds across web portfolios, AI workflows, and
                  studio automation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="w-full py-2.5 px-4 text-sm font-semibold rounded-full bg-[#222320] text-white hover:bg-black transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>Browse Courses</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
