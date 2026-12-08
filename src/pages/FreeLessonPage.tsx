import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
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
import { StudioImage } from '../components/StudioImage';
import { useFoundry } from '../context/FoundryContext';
import { CHECKLIST_ITEMS } from '../data/seedData';
import { getCourseStatusBadge, resolveCourseCohort } from '../types/foundry';
import { downloadAiSlopChecklist } from '../utils/checklistDownload';
import { isExternalUrl, safeExternalHref } from '../utils/url';
import type { AppRoute } from '../components/Layout';

interface FreeLessonPageProps {
  mode: 'index' | 'detail';
  lessonSlug?: string;
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string }
  ) => void;
  onWaitlist: (courseId: string) => void;
}

const LESSON_CHAPTERS = [
  {
    time: '00:00 – 02:30',
    title: '01. Why default AI sites look alike',
    summary:
      'Spot the five visual habits models reach for when given vague prompts: pill clusters, purple gradients, generic buzzwords, and weak drawing scale.',
  },
  {
    time: '02:30 – 06:15',
    title: '02. Side-by-side homepage teardown',
    summary:
      'Compare an unguided AI architecture homepage against a restrained monograph layout built with custom instructions.',
  },
  {
    time: '06:15 – 10:00',
    title: '03. The six-point fix pass',
    summary:
      'Walk through how we stripped decorative clutter, restored floorplan legibility, and verified the Firestore security rules.',
  },
];

function toEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtube.com') && parsed.searchParams.get('v')) {
      return `https://www.youtube.com/embed/${parsed.searchParams.get('v')}`;
    }
    if (parsed.hostname === 'youtu.be') {
      return `https://www.youtube.com/embed${parsed.pathname}`;
    }
    if (parsed.hostname.includes('loom.com') && parsed.pathname.includes('/share/')) {
      return `https://www.loom.com/embed/${parsed.pathname.split('/share/')[1]}`;
    }
    return url;
  } catch {
    return null;
  }
}

export function FreeLessonPage({
  mode,
  lessonSlug,
  onNavigate,
  onWaitlist,
}: FreeLessonPageProps) {
  const { courses, cohorts, featuredCourse, loadingCatalog } = useFoundry();
  const [activeChapter, setActiveChapter] = useState(0);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'before' | 'after'>('side-by-side');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const publishedLessonCourses = useMemo(
    () =>
      courses
        .filter((c) => c.published && c.free_lesson?.is_published)
        .sort((a, b) => a.sort_order - b.sort_order),
    [courses]
  );

  const matchedCourse = useMemo(
    () => (lessonSlug ? courses.find((c) => c.free_lesson?.slug === lessonSlug) : undefined),
    [courses, lessonSlug]
  );

  const parentCourse = useMemo(
    () => matchedCourse || publishedLessonCourses[0] || featuredCourse,
    [matchedCourse, publishedLessonCourses, featuredCourse]
  );
  const parentCohort = resolveCourseCohort(parentCourse, cohorts);

  const checklistStorageKey = `foundry_checklist_${parentCourse.free_lesson.slug}_v1`;
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(checklistStorageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(checklistStorageKey);
      setCheckedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setCheckedIds([]);
    }
  }, [checklistStorageKey]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(checklistStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setCheckedIds([]);
    try {
      window.localStorage.removeItem(checklistStorageKey);
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleCopyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      setCopiedPrompt(false);
    }
  };

  // PAGE 4A: /lessons HUB INDEX
  if (mode === 'index') {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-20">
        <HeroEntrance className="max-w-3xl pb-8 sm:pb-12">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3">Free Lessons</p>
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white [text-wrap:balance] mb-4">
            Free practical lessons for architects who build.
          </h1>
          <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed">
            Focused architectural teardowns, custom instructions, and audit checklists drawn directly
            from Foundry cohorts.
          </p>
        </HeroEntrance>

        <DraftStagger className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {publishedLessonCourses.map((course, idx) => (
            <DraftStaggerItem key={course.id}>
              <motion.article
                whileHover={{ y: -3 }}
                transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col justify-between h-full"
              >
                <div>
                  <StudioImage
                    src={
                      course.free_lesson.slug === 'spot-and-fix-ai-slop'
                        ? STUDIO_IMAGES.lessonSlopComparison
                        : resolveCourseCoverImage(course.cover_image_url, idx)
                    }
                    alt={course.free_lesson.title}
                    aspectClass="aspect-[16/9] rounded-none border-0 border-b border-[#353734]"
                  />
                  <div className="p-5 sm:p-7">
                    <p className="text-xs font-mono text-[#D4FF3A] mb-2">
                      From: {course.title} · {course.free_lesson.duration}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-white mb-3">
                      {course.free_lesson.title}
                    </h2>
                    <p className="text-sm text-[#A2A6A0] leading-relaxed">
                      {course.free_lesson.subtitle}
                    </p>
                  </div>
                </div>
                <div className="px-5 sm:px-7 pb-6 sm:pb-7 pt-2 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('lesson', { lessonSlug: course.free_lesson.slug })}
                    className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Watch Lesson →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('course', { courseSlug: course.slug })}
                    className="text-xs font-medium text-[#DFE2E2] hover:text-[#D4FF3A] py-1 cursor-pointer"
                  >
                    View Course
                  </button>
                </div>
              </motion.article>
            </DraftStaggerItem>
          ))}
        </DraftStagger>
      </div>
    );
  }

  // PAGE 4B: /lessons/[slug] DETAIL VIEW
  if (lessonSlug && !matchedCourse && !loadingCatalog) {
    return (
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 sm:py-24">
        <div className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-6 sm:p-10 space-y-5">
          <p className="text-xs font-mono text-[#D4FF3A]">Lesson Not Found</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            We couldn&apos;t find that free lesson.
          </h1>
          <p className="text-sm sm:text-base text-[#A2A6A0] leading-relaxed">
            The breakdown link may have changed or is no longer published. Browse all available
            Foundry lessons below.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('lessons')}
              className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
            >
              Browse Free Lessons →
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

  const lesson = parentCourse.free_lesson;
  const embedSrc = isExternalUrl(lesson.video_url) ? toEmbedUrl(lesson.video_url) : null;
  const isAiSlopLesson = lesson.slug === 'spot-and-fix-ai-slop';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#A2A6A0] mb-6 sm:mb-8">
        <button
          type="button"
          onClick={() => onNavigate('lessons')}
          className="hover:text-[#D4FF3A] transition-colors cursor-pointer"
        >
          Free Lessons
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => onNavigate('course', { courseSlug: parentCourse.slug })}
          className="hover:text-[#D4FF3A] transition-colors cursor-pointer text-left"
        >
          {parentCourse.title}
        </button>
      </div>

      {/* Header */}
      <HeroEntrance className="max-w-3xl mb-10 sm:mb-12">
        <p className="text-xs font-mono text-[#D4FF3A] mb-3">
          {lesson.badge} · {lesson.duration}
        </p>
        <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-[1.06] text-white [text-wrap:balance] mb-4">
          {lesson.title}
        </h1>
        <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-6">
          {lesson.subtitle}
        </p>
        {safeExternalHref(lesson.checklist_download_url) ? (
          <a
            href={safeExternalHref(lesson.checklist_download_url)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-all duration-150 hover:-translate-y-0.5 whitespace-normal sm:whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download Checklist ↓</span>
          </a>
        ) : isAiSlopLesson ? (
          <button
            type="button"
            onClick={downloadAiSlopChecklist}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-all duration-150 hover:-translate-y-0.5 cursor-pointer whitespace-normal sm:whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download Checklist ↓</span>
          </button>
        ) : null}
      </HeroEntrance>

      {/* Video Player or Interactive Teardown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-12 sm:mb-16">
        <div
          className={`${
            isAiSlopLesson ? 'lg:col-span-8' : 'lg:col-span-12'
          } bg-[#292B27] text-[#DFE2E2] rounded-2xl overflow-hidden border border-[#353734] flex flex-col`}
        >
          {embedSrc ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={embedSrc}
                title={lesson.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="relative">
              <StudioImage
                src={
                  isAiSlopLesson
                    ? STUDIO_IMAGES.lessonSlopComparison
                    : resolveCourseCoverImage(parentCourse.cover_image_url, 0)
                }
                alt={lesson.title}
                aspectClass="aspect-[16/9] rounded-none border-0"
              />
              <div className="bg-gradient-to-t from-[#222320] via-[#222320]/85 to-transparent p-4 sm:p-6 md:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  {isAiSlopLesson ? (
                    <>
                      <p className="font-mono text-xs text-[#D4FF3A] mb-1 tabular-nums">
                        {LESSON_CHAPTERS[activeChapter].time}
                      </p>
                      <h2 className="font-display text-lg md:text-xl font-semibold text-white">
                        {LESSON_CHAPTERS[activeChapter].title}
                      </h2>
                      <p className="text-sm text-[#A2A6A0] mt-1 max-w-xl">
                        {LESSON_CHAPTERS[activeChapter].summary}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-mono text-xs text-[#D4FF3A] mb-1 tabular-nums">
                        {lesson.badge}
                      </p>
                      <h2 className="font-display text-lg md:text-xl font-semibold text-white">
                        {lesson.title}
                      </h2>
                      <p className="text-sm text-[#A2A6A0] mt-1 max-w-xl">{lesson.subtitle}</p>
                    </>
                  )}
                </div>
                <div className="inline-flex items-center gap-2 text-xs font-mono text-[#D4FF3A] shrink-0">
                  <Play className="w-4 h-4" />
                  <span>{lesson.duration} walkthrough</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {isAiSlopLesson && (
          <div className="lg:col-span-4 bg-[#292B27] border border-[#353734] rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-mono text-[#D4FF3A] mb-4">Lesson Chapters</p>
              <div className="space-y-2.5">
                {LESSON_CHAPTERS.map((chap, idx) => (
                  <button
                    key={chap.title}
                    type="button"
                    onClick={() => setActiveChapter(idx)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      activeChapter === idx
                        ? 'bg-[#2A2F1E] border-[#D4FF3A]'
                        : 'bg-[#222320] border-[#353734] hover:border-[#A2A6A0]'
                    }`}
                  >
                    <p className="font-mono text-xs text-[#D4FF3A] mb-1 tabular-nums">{chap.time}</p>
                    <p className="font-display text-sm font-semibold text-white">{chap.title}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-6 text-xs text-[#A2A6A0] leading-relaxed">
              Part of <span className="text-white font-medium">{parentCourse.title}</span>.
            </div>
          </div>
        )}
      </section>

      {/* Key Takeaways */}
      {lesson.key_takeaways.length > 0 && (
        <section className="mb-16">
          <DraftReveal>
            <p className="text-xs font-mono text-[#D4FF3A] mb-2">Key Takeaways</p>
            <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white mb-6">
              What to Apply Today
            </h2>
          </DraftReveal>
          <DraftStagger className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {lesson.key_takeaways.map((takeaway, idx) => (
              <DraftStaggerItem key={takeaway.title}>
                <motion.div
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
                  className="bg-[#292B27] border border-[#353734] hover:border-[#D4FF3A]/45 transition-colors rounded-2xl p-6 h-full"
                >
                  <p className="font-mono text-xs text-[#D4FF3A] mb-3 tabular-nums">0{idx + 1}</p>
                  <h3 className="font-display text-lg font-semibold text-white mb-2">
                    {takeaway.title}
                  </h3>
                  <p className="text-sm text-[#A2A6A0] leading-relaxed">{takeaway.description}</p>
                </motion.div>
              </DraftStaggerItem>
            ))}
          </DraftStagger>
        </section>
      )}

      {/* Copy-Paste Resource */}
      {lesson.copy_paste_resource?.content && (
        <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-7 md:p-9 mb-12 sm:mb-16">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <p className="text-xs font-mono text-[#D4FF3A] mb-1">Copy-Paste Resource</p>
              <h2 className="font-display text-xl font-semibold text-white">
                {lesson.copy_paste_resource.label}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyPrompt(lesson.copy_paste_resource!.content)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[#222320] border border-[#353734] text-[#D4FF3A] hover:border-[#D4FF3A] transition-colors cursor-pointer self-start sm:self-center"
            >
              {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPrompt ? 'Copied to clipboard' : 'Copy prompt'}</span>
            </button>
          </div>
          <pre className="bg-[#222320] border border-[#353734] rounded-xl p-4 sm:p-5 text-xs md:text-sm font-mono text-[#DFE2E2] whitespace-pre-wrap break-words leading-relaxed overflow-x-auto">
            {lesson.copy_paste_resource.content}
          </pre>
        </section>
      )}

      {/* Interactive Comparison & Audit Checklist for the AI Slop Lesson */}
      {isAiSlopLesson && (
        <>
          <section className="mb-12 sm:mb-16">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-mono text-[#D4FF3A] mb-2">Interactive comparison</p>
                <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-white">
                  Two homepages side by side
                </h2>
              </div>

              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#292B27] border border-[#353734] rounded-xl w-full sm:w-auto self-start">
                {([
                  { id: 'side-by-side', label: 'Side by side' },
                  { id: 'before', label: 'Generic AI draft' },
                  { id: 'after', label: 'Foundry fix' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewMode(tab.id)}
                    className={`px-2 sm:px-3 py-2 sm:py-1.5 text-[11px] sm:text-xs font-medium rounded-lg transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap ${
                      viewMode === tab.id
                        ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                        : 'text-[#A2A6A0] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`grid gap-6 ${
                viewMode === 'side-by-side'
                  ? 'grid-cols-1 lg:grid-cols-2'
                  : 'grid-cols-1 max-w-3xl'
              }`}
            >
              {(viewMode === 'side-by-side' || viewMode === 'before') && (
                <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6 md:p-7">
                  <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#353734]">
                    <span className="font-display font-semibold text-base text-white">
                      Homepage A: Unguided AI Draft
                    </span>
                    <span className="font-mono text-xs text-[#FF7B7B]">4 slop tells</span>
                  </div>

                  {/* Deliberate example of generic AI slop */}
                  <div className="rounded-xl border border-[#353734] bg-[#FAF9FF] p-5 mb-5">
                    <div className="flex flex-wrap gap-2 mb-3">
                      <span className="px-2.5 py-0.5 text-[11px] bg-purple-100 text-purple-700 rounded-full">
                        AI Powered
                      </span>
                      <span className="px-2.5 py-0.5 text-[11px] bg-emerald-100 text-emerald-700 rounded-full">
                        Open for Work
                      </span>
                    </div>
                    <p className="font-display text-xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
                      Elevating Spatial Experiences Through Visionary Design
                    </p>
                    <p className="text-xs text-slate-600">
                      Synergizing sustainable materiality and futuristic workflows to craft iconic
                      human environments.
                    </p>
                  </div>

                  <ul className="space-y-2 text-sm text-[#A2A6A0]">
                    <li>01. Pill badges stacked above the headline add visual noise.</li>
                    <li>02. Purple-indigo gradient distracts from architectural drawings.</li>
                    <li>03. Generic filler words say nothing about site, climate, or structure.</li>
                    <li>04. Contact form had no database validation or spam guard.</li>
                  </ul>
                </div>
              )}

              {(viewMode === 'side-by-side' || viewMode === 'after') && (
                <div className="bg-[#2A2F1E] border border-[#D4FF3A]/45 rounded-2xl p-6 md:p-7">
                  <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#353734]">
                    <span className="font-display font-semibold text-base text-white">
                      Homepage B: Foundry Fixed Edit
                    </span>
                    <span className="font-mono text-xs text-[#D4FF3A]">Passed audit</span>
                  </div>

                  <div className="rounded-xl border border-[#353734] bg-[#222320] p-5 mb-5">
                    <p className="font-mono text-[11px] text-[#D4FF3A] mb-3">
                      Selected works · Lagos &amp; Abuja · 2022–2026
                    </p>
                    <p className="font-display text-xl font-semibold text-white tracking-tight mb-2">
                      Civic timber and laterite studies for dense urban housing.
                    </p>
                    <p className="text-xs text-[#A2A6A0]">
                      Five studio projects documented with measured floorplans, section cuts, and
                      daylighting studies.
                    </p>
                  </div>

                  <ul className="space-y-2 text-sm text-[#DFE2E2]">
                    <li>01. Metadata rendered as quiet unboxed text with middle-dot separators.</li>
                    <li>02. Restrained Charcoal canvas keeps focus on architectural drawings.</li>
                    <li>03. Specific material, location, and typological language.</li>
                    <li>04. Authenticated Firestore CMS with strict owner-only rules.</li>
                  </ul>
                </div>
              )}
            </div>
          </section>

          <section className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-8 md:p-10 mb-10 sm:mb-14">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-[#353734]">
              <div>
                <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                  {checkedIds.length} of {CHECKLIST_ITEMS.length} checked
                </p>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  One-page AI slop audit checklist
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
                {checkedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={resetChecklist}
                    className="text-xs font-mono text-[#A2A6A0] hover:text-white underline cursor-pointer"
                  >
                    Reset checklist
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadAiSlopChecklist}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4FF3A]" />
                  Download Checklist ↓
                </button>
              </div>
            </div>

            <div className="divide-y divide-[#353734]">
              {CHECKLIST_ITEMS.map((item, idx) => {
                const checked = checkedIds.includes(item.id);
                return (
                  <label key={item.id} className="py-4 flex items-start gap-4 cursor-pointer group">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={item.title}
                      onClick={() => toggleItem(item.id)}
                      className={`w-5 h-5 mt-0.5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#D4FF3A] border-[#D4FF3A] text-[#222320]'
                          : 'bg-[#222320] border-[#353734] group-hover:border-[#D4FF3A]'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </button>
                    <div>
                      <p
                        className={`text-sm md:text-base font-medium ${
                          checked ? 'line-through text-[#7A7E78]' : 'text-white'
                        }`}
                      >
                        0{idx + 1}. {item.title}
                      </p>
                      <p className="text-sm text-[#A2A6A0] mt-1 leading-relaxed">{item.detail}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Parent Course Conversion Banner */}
      <DraftReveal>
        <section className="relative overflow-hidden bg-[#D4FF3A] text-[#222320] rounded-2xl sm:rounded-3xl p-6 sm:p-8 md:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
          <SurfaceDitherPattern variant="lime" />
          <div className="relative z-10 max-w-xl">
            <p className="text-xs font-mono text-[#222320]/80 font-medium mb-2 tabular-nums">
              {getCourseStatusBadge(parentCourse, parentCohort)}
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight mb-2">
              {parentCourse.title}
            </h2>
            <p className="text-sm md:text-base text-[#222320]/85">{parentCourse.subtitle}</p>
          </div>
          <div className="relative z-10 w-full lg:w-auto shrink-0">
            <DynamicCourseCta
              course={parentCourse}
              cohort={parentCohort}
              variant="limeBanner"
              onWaitlist={onWaitlist}
              onOpenLesson={(slug) => onNavigate('lesson', { lessonSlug: slug })}
              onOpenLessonsHub={() => onNavigate('lessons')}
              secondaryOverride={
                parentCourse.has_detail_page
                  ? {
                      label: 'View Full Syllabus →',
                      onClick: () => onNavigate('course', { courseSlug: parentCourse.slug }),
                    }
                  : {
                      label: 'Explore All Courses →',
                      onClick: () => onNavigate('courses'),
                    }
              }
            />
          </div>
        </section>
      </DraftReveal>
    </div>
  );
}
