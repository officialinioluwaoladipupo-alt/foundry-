import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFoundry } from '../context/FoundryContext';
import { db } from '../lib/firebase';
import {
  buildDefaultCohortForCourse,
  buildNextCohortForCourse,
  createBlankCourse,
  formatAdminError,
  getTimestampMillis,
  slugifyTitle,
} from '../utils/adminHelpers';
import { downloadCsv } from '../utils/csvExport';
import { StudioImage } from '../components/StudioImage';
import { extractTallyFormId } from '../utils/tally';
import { safeExternalHref, safeMediaHref } from '../utils/url';
import {
  resolveCourseCohort,
  type ArtifactType,
  type Cohort,
  type CourseDocument,
  type CourseStatus,
  type DeliveryMode,
  type SiteSettings,
} from '../types/foundry';

interface AdminNotice {
  kind: 'success' | 'error';
  text: string;
}

function NoticeBanner({ notice }: { notice: AdminNotice | null }) {
  if (!notice) return null;
  const isError = notice.kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
        isError
          ? 'border-[#FF7B7B]/45 bg-[#2A1D1D]/70 text-[#FF9B9B]'
          : 'border-[#D4FF3A]/40 bg-[#2A2F1E]/60 text-[#D4FF3A]'
      }`}
    >
      {isError ? (
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF7B7B]" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#D4FF3A]" />
      )}
      <span className="leading-relaxed break-words">{notice.text}</span>
    </div>
  );
}

export function AdminConsolePage() {
  const {
    user,
    authReady,
    isAdmin,
    isFirestoreSeeded,
    siteSettings,
    courses,
    cohorts,
    featuredCourse,
    featuredCohort,
    cohortPrivate,
    adminWaitlists,
    signInWithGoogle,
    signOutUser,
    seedFirestoreCatalog,
    updateSiteSettings,
    saveCourseDocument,
    deleteCourseDocument,
    deleteWaitlistEntry,
    updateCohort,
    deleteCohort,
    updateCohortPrivate,
    deleteCohortPrivate,
  } = useFoundry();

  const [adminSubTab, setAdminSubTab] = useState<'courses' | 'cohorts' | 'settings'>('courses');

  // Site Settings Draft
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<AdminNotice | null>(null);

  // Course Editor Draft
  const [selectedCourseId, setSelectedCourseId] = useState<string>(featuredCourse.id);
  const [pendingCourseSwitchId, setPendingCourseSwitchId] = useState<string | null>(null);
  const [draftCourse, setDraftCourse] = useState<CourseDocument>(featuredCourse);
  const [courseDirty, setCourseDirty] = useState(false);
  const [customIdTouched, setCustomIdTouched] = useState(false);
  const [customSlugTouched, setCustomSlugTouched] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingCourse, setDeletingCourse] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseNotice, setCourseNotice] = useState<AdminNotice | null>(null);

  // Cohort Editor Draft
  const [selectedCohortId, setSelectedCohortId] = useState<string>(featuredCohort.id);
  const [pendingCohortSwitchId, setPendingCohortSwitchId] = useState<string | null>(null);
  const [draftCohort, setDraftCohort] = useState<Cohort>(featuredCohort);
  const [cohortDirty, setCohortDirty] = useState(false);
  const [draftGroupLink, setDraftGroupLink] = useState(
    cohortPrivate?.cohortId === featuredCohort.id ? cohortPrivate.communityGroupLink || '' : ''
  );
  const [draftLiveSessionLink, setDraftLiveSessionLink] = useState(
    cohortPrivate?.cohortId === featuredCohort.id ? cohortPrivate.liveSessionLink || '' : ''
  );
  const [draftPreWorkNote, setDraftPreWorkNote] = useState(
    cohortPrivate?.cohortId === featuredCohort.id ? cohortPrivate.preWorkChecklistNote || '' : ''
  );
  const [confirmDeleteCohortId, setConfirmDeleteCohortId] = useState<string | null>(null);
  const [deletingCohort, setDeletingCohort] = useState(false);
  const [savingCohort, setSavingCohort] = useState(false);
  const [cohortNotice, setCohortNotice] = useState<AdminNotice | null>(null);
  const [syncingSeed, setSyncingSeed] = useState(false);
  const [confirmSeedReset, setConfirmSeedReset] = useState(false);
  const [waitlistNotice, setWaitlistNotice] = useState<AdminNotice | null>(null);
  const [confirmDeleteWaitlistId, setConfirmDeleteWaitlistId] = useState<string | null>(null);
  const [deletingWaitlistId, setDeletingWaitlistId] = useState<string | null>(null);
  const [courseFilterId, setCourseFilterId] = useState<string>('all');
  const [waitlistSearch, setWaitlistSearch] = useState('');

  // Warn before unloading browser tab when any admin editor has unsaved edits
  useEffect(() => {
    const hasUnsaved = settingsDirty || courseDirty || cohortDirty;
    if (!hasUnsaved) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [settingsDirty, courseDirty, cohortDirty]);

  // Sync Site Settings only when not actively editing
  useEffect(() => {
    if (!settingsDirty) {
      setDraftSettings(siteSettings);
    }
  }, [siteSettings, settingsDirty]);

  // Sync Selected Course only when not actively editing
  useEffect(() => {
    if (isCreatingNew || courseDirty) return;
    const matched = courses.find((c) => c.id === selectedCourseId);
    if (matched) {
      setDraftCourse(matched);
    } else if (courses.length > 0) {
      setSelectedCourseId(courses[0].id);
      setDraftCourse(courses[0]);
    }
  }, [courses, selectedCourseId, isCreatingNew, courseDirty]);

  // Sync Selected Cohort only when not actively editing
  useEffect(() => {
    if (cohortDirty) return;
    const matched = cohorts.find((c) => c.id === selectedCohortId) || featuredCohort;
    if (matched) {
      setSelectedCohortId(matched.id);
      setDraftCohort(matched);
    }
  }, [cohorts, selectedCohortId, featuredCohort, cohortDirty]);

  // Load cohortPrivate for whichever cohort is currently selected (never overwriting unsaved edits)
  useEffect(() => {
    if (!authReady || !user || !isAdmin || !selectedCohortId || cohortDirty) return;
    let active = true;
    getDoc(doc(db, 'cohortPrivate', selectedCohortId))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as {
            communityGroupLink?: string;
            liveSessionLink?: string;
            preWorkChecklistNote?: string;
          };
          setDraftGroupLink(data.communityGroupLink || '');
          setDraftLiveSessionLink(data.liveSessionLink || '');
          setDraftPreWorkNote(data.preWorkChecklistNote || '');
          return;
        }
        if (cohortPrivate?.cohortId === selectedCohortId) {
          setDraftGroupLink(cohortPrivate.communityGroupLink || '');
          setDraftLiveSessionLink(cohortPrivate.liveSessionLink || '');
          setDraftPreWorkNote(cohortPrivate.preWorkChecklistNote || '');
        } else {
          setDraftGroupLink('');
          setDraftLiveSessionLink('');
          setDraftPreWorkNote('');
        }
      })
      .catch((err) => {
        if (!active) return;
        setCohortNotice({
          kind: 'error',
          text: formatAdminError(err, `Unable to load private links for ${selectedCohortId}.`),
        });
      });
    return () => {
      active = false;
    };
  }, [authReady, user, isAdmin, selectedCohortId, cohortPrivate, cohortDirty]);

  const linkedCohortCourse = useMemo(
    () => courses.find((c) => c.id === draftCohort.courseId) || featuredCourse,
    [courses, draftCohort.courseId, featuredCourse]
  );

  const publishedCoursesCount = useMemo(
    () => courses.filter((c) => c.published).length,
    [courses]
  );

  const publishedLessonsCount = useMemo(
    () => courses.filter((c) => c.free_lesson?.is_published).length,
    [courses]
  );

  const activeTallyCourses = useMemo(
    () =>
      courses
        .map((course) => ({
          course,
          formId: extractTallyFormId(course.pricing.waitlist_url),
        }))
        .filter((entry): entry is { course: CourseDocument; formId: string } =>
          Boolean(entry.formId)
        ),
    [courses]
  );

  const filteredWaitlists = useMemo(() => {
    const q = waitlistSearch.trim().toLowerCase();
    return [...adminWaitlists]
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt))
      .filter((item) => {
        if (courseFilterId !== 'all' && item.courseId !== courseFilterId) {
          return false;
        }
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          item.schoolOrStudio.toLowerCase().includes(q) ||
          item.level.toLowerCase().includes(q)
        );
      });
  }, [adminWaitlists, courseFilterId, waitlistSearch]);

  const updateCoursePricing = (patch: Partial<CourseDocument['pricing']>) => {
    setCourseDirty(true);
    setDraftCourse((prev) => ({
      ...prev,
      pricing: { ...prev.pricing, ...patch },
    }));
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsNotice(null);
    if (draftSettings.tagline.trim().length < 3 || draftSettings.current_year.trim().length < 4) {
      setSettingsNotice({
        kind: 'error',
        text: 'Tagline (min 3 chars) and Year (min 4 chars) are required.',
      });
      return;
    }
    const urlChecks: Array<[string, string]> = [
      ['Community URL', draftSettings.community_url],
      ['Founder Portfolio URL', draftSettings.founder_portfolio_url],
      ['Instagram URL', draftSettings.social_links.instagram],
      ['X URL', draftSettings.social_links.x],
      ['LinkedIn URL', draftSettings.social_links.linkedin],
      ['YouTube URL', draftSettings.social_links.youtube],
    ];
    for (const [label, raw] of urlChecks) {
      if (raw.trim() && !safeExternalHref(raw)) {
        setSettingsNotice({
          kind: 'error',
          text: `${label} must be a valid https:// or http:// URL.`,
        });
        return;
      }
    }
    setSavingSettings(true);
    try {
      await updateSiteSettings(draftSettings);
      setSettingsDirty(false);
      setSettingsNotice({
        kind: 'success',
        text: 'Site settings saved to Firestore. All global variables updated.',
      });
    } catch (err) {
      setSettingsNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to save site settings.'),
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourseNotice(null);
    const candidateId = draftCourse.id
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120);
    const cleanSlug =
      slugifyTitle(draftCourse.slug || candidateId) || slugifyTitle(candidateId) || candidateId;
    const cleanLessonSlug =
      slugifyTitle(draftCourse.free_lesson.slug || `${cleanSlug}-preview`) ||
      `${cleanSlug}-preview`;

    if (
      candidateId.length < 2 ||
      cleanSlug.length < 2 ||
      draftCourse.title.trim().length < 3 ||
      draftCourse.subtitle.trim().length < 3 ||
      draftCourse.track.trim().length < 2
    ) {
      setCourseNotice({
        kind: 'error',
        text: 'Course ID, slug, title (3+ chars), subtitle (3+ chars), and track are required.',
      });
      return;
    }

    if (isCreatingNew && courses.some((c) => c.id === candidateId)) {
      setCourseNotice({
        kind: 'error',
        text: `A course with ID "${candidateId}" already exists. Edit the Document ID before saving a new course.`,
      });
      return;
    }

    const duplicateSlugCourse = courses.find((c) => c.id !== candidateId && c.slug === cleanSlug);
    if (duplicateSlugCourse) {
      setCourseNotice({
        kind: 'error',
        text: `URL slug "${cleanSlug}" is already used by "${duplicateSlugCourse.title}". Choose a unique slug.`,
      });
      return;
    }

    const urlChecks: Array<[string, string]> = [
      ['Selar Checkout URL', draftCourse.pricing.selar_url],
      ['Waitlist Form URL', draftCourse.pricing.waitlist_url],
      ['Gumroad URL', draftCourse.pricing.gumroad_url],
      ['Free Lesson Video URL', draftCourse.free_lesson.video_url],
      ['Checklist Download URL', draftCourse.free_lesson.checklist_download_url || ''],
    ];
    for (const [label, raw] of urlChecks) {
      if (raw.trim() && !safeExternalHref(raw)) {
        setCourseNotice({
          kind: 'error',
          text: `${label} must be a valid https:// or http:// URL.`,
        });
        return;
      }
    }
    const rawCoverUrl = (draftCourse.cover_image_url || '').trim();
    if (rawCoverUrl && !safeMediaHref(rawCoverUrl)) {
      setCourseNotice({
        kind: 'error',
        text: 'Cover Image URL must be a valid https://, http://, or local /assets/... path.',
      });
      return;
    }
    for (let i = 0; i < draftCourse.testimonials.length; i += 1) {
      const liveUrl = (draftCourse.testimonials[i]?.live_project_url || '').trim();
      if (liveUrl && !safeExternalHref(liveUrl)) {
        setCourseNotice({
          kind: 'error',
          text: `Testimonial #${i + 1} Live Site URL must be a valid https:// or http:// URL.`,
        });
        return;
      }
    }

    const previousCourse = courses.find((c) => c.id === candidateId);

    setSavingCourse(true);
    try {
      const cleanedDeliverables = draftCourse.deliverables
        .map((d) => ({
          ...d,
          title: d.title.trim(),
          description: d.description.trim(),
        }))
        .filter((d) => d.title.length > 0 || d.description.length > 0);

      const cleanedCurriculum = draftCourse.curriculum
        .map((grp) => ({
          group_label: grp.group_label.trim() || 'Module',
          items: grp.items
            .map((item) => ({
              ...item,
              step_label: item.step_label.trim(),
              title: item.title.trim(),
              summary: item.summary.trim(),
              deliverable_output: (item.deliverable_output || '').trim(),
            }))
            .filter((item) => item.title.length > 0 || item.summary.length > 0),
        }))
        .filter((grp) => grp.group_label.length > 0);

      const cleanedTakeaways = draftCourse.free_lesson.key_takeaways
        .map((kt) => ({
          title: kt.title.trim(),
          description: kt.description.trim(),
        }))
        .filter((kt) => kt.title.length > 0 || kt.description.length > 0);

      const cleanedFaqs = draftCourse.faqs
        .map((f) => ({
          question: f.question.trim(),
          answer: f.answer.trim(),
        }))
        .filter((f) => f.question.length > 0 || f.answer.length > 0);

      const cleanedTestimonials = draftCourse.testimonials
        .map((t) => ({
          ...t,
          student_name: t.student_name.trim(),
          role_or_school: t.role_or_school.trim(),
          quote: t.quote.trim(),
          live_project_url: (t.live_project_url || '').trim(),
        }))
        .filter((t) => t.student_name.length > 0 || t.quote.length > 0);

      const nextCourse: CourseDocument = {
        ...draftCourse,
        id: candidateId,
        slug: cleanSlug,
        free_lesson: {
          ...draftCourse.free_lesson,
          slug: cleanLessonSlug,
          key_takeaways: cleanedTakeaways,
        },
        problem: {
          ...draftCourse.problem,
          paragraphs: draftCourse.problem.paragraphs.map((p) => p.trim()).filter(Boolean),
        },
        deliverables: cleanedDeliverables,
        curriculum: cleanedCurriculum,
        prerequisites: draftCourse.prerequisites.map((p) => p.trim()).filter(Boolean),
        faqs: cleanedFaqs,
        testimonials: cleanedTestimonials,
        pricing: {
          ...draftCourse.pricing,
        },
      };

      const savedId = await saveCourseDocument(nextCourse);

      // Keep featured_course_slug valid if the highlighted course's slug changed
      if (
        previousCourse &&
        previousCourse.slug === siteSettings.featured_course_slug &&
        cleanSlug !== previousCourse.slug
      ) {
        await updateSiteSettings({
          ...siteSettings,
          featured_course_slug: cleanSlug,
        });
      }

      // Auto-sync the primary matching cohort (using resolveCourseCohort) or auto-provision a cohort for brand-new courses
      const existingCohort = resolveCourseCohort({ ...nextCourse, id: savedId }, cohorts);
      if (existingCohort) {
        const nextCohortStatus: Cohort['status'] =
          nextCourse.status === 'self_paced'
            ? 'self-paced'
            : nextCourse.status === 'closed'
              ? 'full'
              : nextCourse.status === 'early_bird' || nextCourse.status === 'standard'
                ? 'open'
                : 'waitlist';
        const nextCohortName =
          nextCourse.status === 'self_paced'
            ? 'Self-Paced Edition'
            : nextCourse.cohort_number !== null &&
                (/^cohort\s+\d+$/i.test(existingCohort.name.trim()) ||
                  existingCohort.name === 'Self-Paced Edition')
              ? `Cohort ${nextCourse.cohort_number}`
              : existingCohort.name;

        const syncedCohort: Cohort = {
          ...existingCohort,
          name: nextCohortName,
          status: nextCohortStatus,
          depositPrice: '',
          balancePrice: '',
          earlyBird: {
            ...existingCohort.earlyBird,
            active: nextCourse.status === 'early_bird',
          },
          tiers: existingCohort.tiers.map((tier) => {
            if (tier.id === 'early-bird') {
              return { ...tier, price: nextCourse.pricing.ngn_early_bird };
            }
            if (tier.id === 'standard') {
              return {
                ...tier,
                price: nextCourse.pricing.ngn_standard,
              };
            }
            return tier;
          }),
        };

        await updateCohort(syncedCohort);
        if (draftCohort.id === syncedCohort.id && !cohortDirty) {
          setDraftCohort(syncedCohort);
        }
      } else {
        const autoCohort = buildDefaultCohortForCourse({ ...nextCourse, id: savedId });
        await updateCohort(autoCohort);
      }

      setDraftCourse({ ...nextCourse, id: savedId });
      setIsCreatingNew(false);
      setCourseDirty(false);
      setPendingCourseSwitchId(null);
      setCustomIdTouched(false);
      setCustomSlugTouched(false);
      setConfirmDeleteId(null);
      setSelectedCourseId(savedId);
      setCourseNotice({
        kind: 'success',
        text: `Saved "${nextCourse.title}" (${nextCourse.status}) & synced cohort status and pricing.`,
      });
    } catch (err) {
      setCourseNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to save course document.'),
      });
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    if (courses.length <= 1) {
      setCourseNotice({
        kind: 'error',
        text: 'At least one course must remain in the catalog.',
      });
      setConfirmDeleteId(null);
      return;
    }

    const deletedCourse = courses.find((c) => c.id === courseId);
    setDeletingCourse(true);
    setCourseNotice(null);
    try {
      const linkedCohorts = cohorts.filter((c) => c.courseId === courseId);

      for (const ch of linkedCohorts) {
        await deleteCohortPrivate(ch.id);
        await deleteCohort(ch.id);
      }
      await deleteCourseDocument(courseId);

      const remaining = courses.filter((c) => c.id !== courseId);
      if (
        deletedCourse &&
        deletedCourse.slug === siteSettings.featured_course_slug &&
        remaining[0]
      ) {
        await updateSiteSettings({
          ...siteSettings,
          featured_course_slug: remaining[0].slug,
        });
      }
      if (remaining.length > 0) {
        setSelectedCourseId(remaining[0].id);
        setDraftCourse(remaining[0]);
        setCourseDirty(false);
      }
      setConfirmDeleteId(null);
      setCourseNotice({
        kind: 'success',
        text: `Deleted course "${courseId}" and cleaned up ${linkedCohorts.length} cohort(s).`,
      });
    } catch (err) {
      setCourseNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to delete course.'),
      });
    } finally {
      setDeletingCourse(false);
    }
  };

  const handleCreateNextCohort = async (targetCourse: CourseDocument) => {
    setCohortNotice(null);
    setSavingCohort(true);
    try {
      const nextCohort = buildNextCohortForCourse(targetCourse, cohorts);
      await updateCohort(nextCohort);
      setSelectedCohortId(nextCohort.id);
      setDraftCohort(nextCohort);
      setDraftGroupLink('');
      setDraftLiveSessionLink('');
      setDraftPreWorkNote('');
      setCohortDirty(false);
      setPendingCohortSwitchId(null);
      setConfirmDeleteCohortId(null);
      setCohortNotice({
        kind: 'success',
        text: `Created ${nextCohort.name} for "${targetCourse.title}".`,
      });
    } catch (err) {
      setCohortNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to create new cohort.'),
      });
    } finally {
      setSavingCohort(false);
    }
  };

  const handleDeleteEmptyCohort = async (cohortId: string) => {
    if (cohorts.length <= 1) {
      setCohortNotice({
        kind: 'error',
        text: 'At least one cohort must remain active in Firestore.',
      });
      setConfirmDeleteCohortId(null);
      return;
    }
    setDeletingCohort(true);
    setCohortNotice(null);
    try {
      await deleteCohortPrivate(cohortId);
      await deleteCohort(cohortId);
      const remaining = cohorts.filter((c) => c.id !== cohortId);
      if (remaining[0]) {
        setSelectedCohortId(remaining[0].id);
        setDraftCohort(remaining[0]);
      }
      setConfirmDeleteCohortId(null);
      setPendingCohortSwitchId(null);
      setCohortDirty(false);
      setCohortNotice({
        kind: 'success',
        text: `Deleted cohort "${cohortId}".`,
      });
    } catch (err) {
      setCohortNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to delete cohort.'),
      });
    } finally {
      setDeletingCohort(false);
    }
  };

  const handleSaveCohortAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCohortNotice(null);

    const cleanGroupLink = draftGroupLink.trim();
    const cleanLiveLink = draftLiveSessionLink.trim();
    const cleanPreWorkNote = draftPreWorkNote.trim();

    if (cleanGroupLink.length > 0 && (cleanGroupLink.length < 8 || !safeExternalHref(cleanGroupLink))) {
      setCohortNotice({
        kind: 'error',
        text: 'Private group invite link must be a valid https:// or http:// URL.',
      });
      return;
    }
    if (cleanLiveLink.length > 0 && !safeExternalHref(cleanLiveLink)) {
      setCohortNotice({
        kind: 'error',
        text: 'Live session link must be a valid https:// or http:// URL.',
      });
      return;
    }
    if ((cleanLiveLink.length > 0 || cleanPreWorkNote.length > 0) && cleanGroupLink.length < 8) {
      setCohortNotice({
        kind: 'error',
        text: 'Enter the Private WhatsApp / Discord group invite link first before saving live session link or pre-work notes.',
      });
      return;
    }

    setSavingCohort(true);
    try {
      const targetCourse =
        courses.find((c) => c.id === draftCohort.courseId) || featuredCourse;
      const safeCapacity = Math.min(500, Math.max(1, Math.round(Number(draftCohort.capacity) || 20)));
      const safeSessionCount = Math.min(
        30,
        Math.max(1, Math.round(Number(draftCohort.sessionCount) || 4))
      );

      const isSelfPacedCourse =
        targetCourse.delivery_mode === 'self_paced' || targetCourse.status === 'self_paced';
      const syncedStatus: Cohort['status'] = isSelfPacedCourse
        ? 'self-paced'
        : draftCohort.status;

      const syncedCohort: Cohort = {
        ...draftCohort,
        status: syncedStatus,
        name:
          draftCohort.name.trim().length >= 2
            ? draftCohort.name.trim()
            : isSelfPacedCourse
              ? 'Self-Paced Edition'
              : 'Cohort 1',
        start: draftCohort.start.trim().length >= 3 ? draftCohort.start.trim() : 'TBA 2027',
        end: draftCohort.end.trim().length >= 3 ? draftCohort.end.trim() : 'TBA 2027',
        sessionDates:
          draftCohort.sessionDates.trim().length >= 3
            ? draftCohort.sessionDates.trim()
            : '4 Live Sessions (Recorded)',
        capacity: safeCapacity,
        sessionCount: safeSessionCount,
        seatsLeft: safeCapacity,
        depositPrice: '',
        balancePrice: '',
        earlyBird: {
          ...draftCohort.earlyBird,
          active: targetCourse.status === 'early_bird',
        },
        tiers: draftCohort.tiers.map((tier) => {
          if (tier.id === 'early-bird') {
            return { ...tier, price: targetCourse.pricing.ngn_early_bird || tier.price };
          }
          if (tier.id === 'standard') {
            return { ...tier, price: targetCourse.pricing.ngn_standard || tier.price };
          }
          return tier;
        }),
      };

      await updateCohort(syncedCohort);

      if (cleanGroupLink.length >= 8) {
        await updateCohortPrivate({
          cohortId: syncedCohort.id,
          communityGroupLink: cleanGroupLink,
          liveSessionLink: cleanLiveLink,
          preWorkChecklistNote: cleanPreWorkNote,
        });
      }

      setDraftCohort(syncedCohort);
      setCohortDirty(false);
      setPendingCohortSwitchId(null);
      setCohortNotice({
        kind: 'success',
        text: `Cohort schedule & private links saved (status: ${syncedStatus}).`,
      });
    } catch (err) {
      setCohortNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to save cohort changes.'),
      });
    } finally {
      setSavingCohort(false);
    }
  };

  const handleDeleteWaitlistRow = async (entryId: string) => {
    setDeletingWaitlistId(entryId);
    try {
      await deleteWaitlistEntry(entryId);
      setConfirmDeleteWaitlistId(null);
      setWaitlistNotice({
        kind: 'success',
        text: 'Removed waitlist entry from Firestore.',
      });
    } catch (err) {
      setWaitlistNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to delete waitlist entry.'),
      });
    } finally {
      setDeletingWaitlistId(null);
    }
  };

  const handleSeedSync = async () => {
    setSyncingSeed(true);
    setConfirmSeedReset(false);
    setSettingsNotice(null);
    setCourseNotice(null);
    try {
      await seedFirestoreCatalog();
      setCourseDirty(false);
      setPendingCourseSwitchId(null);
      setSettingsDirty(false);
      setCohortDirty(false);
      setPendingCohortSwitchId(null);
      setSettingsNotice({
        kind: 'success',
        text: 'Unified site_settings and initial courses synced to Firestore.',
      });
      setCourseNotice({
        kind: 'success',
        text: 'Unified site_settings and initial courses synced to Firestore.',
      });
    } catch (err) {
      const msg = formatAdminError(err, 'Failed to sync seed data.');
      setSettingsNotice({ kind: 'error', text: msg });
      setCourseNotice({ kind: 'error', text: msg });
    } finally {
      setSyncingSeed(false);
    }
  };

  const handleExportWaitlistCsv = () => {
    downloadCsv(
      courseFilterId === 'all' ? 'foundry-waitlist.csv' : `foundry-waitlist-${courseFilterId}.csv`,
      [
        'ID',
        'Name',
        'Email',
        'WhatsApp',
        'Course ID',
        'Level',
        'School / Studio',
        'Has Portfolio Site',
        'Projects Ready',
        'Biggest Struggle',
      ],
      filteredWaitlists.map((item) => [
        item.id,
        item.name,
        item.email,
        item.whatsapp,
        item.courseId,
        item.level,
        item.schoolOrStudio,
        item.hasPortfolioSite ? 'Yes' : 'No',
        item.projectsReady,
        item.biggestStruggle,
      ])
    );
  };

  const inputClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none';

  // Isolated Admin Gate (completely separate from visitor UI)
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#1A1B19] text-[#DFE2E2] flex items-center justify-center p-6">
        <p className="text-xs font-mono text-[#A2A6A0]">Checking admin session...</p>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[#1A1B19] text-[#DFE2E2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#292B27] border border-[#353734] rounded-3xl p-8 space-y-6">
          <div className="flex items-center gap-3 text-[#D4FF3A]">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-mono uppercase tracking-wider">
              Foundry Admin Console
            </span>
          </div>

          <div>
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              {user ? 'Access Restricted' : 'Instructor Sign In'}
            </h1>
            <p className="text-sm text-[#A2A6A0] leading-relaxed">
              {user
                ? `Signed in as ${user.email}. This workspace is restricted to authorized Foundry by IVO administrators.`
                : 'Sign in with an authorized Foundry by IVO administrator Google account to manage courses, pricing, and site settings.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!user ? (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="px-5 py-2.5 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer"
              >
                Sign out
              </button>
            )}

            <a
              href="/"
              className="px-5 py-2.5 text-sm font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white transition-colors"
            >
              Return to public site
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1A1B19] text-[#DFE2E2] overflow-x-clip">
      {/* Dedicated Isolated Admin Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#353734] bg-[#222320]/95 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="font-display text-base sm:text-lg font-semibold text-white">Foundry</span>
            <span className="border border-[#D4FF3A] px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-xs font-mono text-[#D4FF3A]">
              ADMIN
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 text-xs font-mono">
            <span className="hidden md:inline text-[#A2A6A0]">{user.email}</span>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-[#D4FF3A] transition-colors whitespace-nowrap"
            >
              <span>Public Site</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 text-[#A2A6A0] hover:text-white cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Architectural Metrics Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Published Courses
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {publishedCoursesCount}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              {courses.length} total in catalog
            </p>
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            {(() => {
              const isSelfPaced =
                linkedCohortCourse.delivery_mode === 'self_paced' ||
                linkedCohortCourse.status === 'self_paced' ||
                draftCohort.status === 'self-paced';
              const statusLabel = isSelfPaced
                ? 'Self-Paced'
                : draftCohort.status === 'open'
                  ? 'Open'
                  : draftCohort.status === 'full'
                    ? 'Closed'
                    : draftCohort.status === 'waitlist'
                      ? 'Waitlist'
                      : 'Planned';
              return (
                <>
                  <p
                    className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1 truncate"
                    title={`${linkedCohortCourse.title} · ${draftCohort.name}`}
                  >
                    {linkedCohortCourse.title.split(':')[0]} · {draftCohort.name}
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#D4FF3A]">
                    {statusLabel}
                  </p>
                  <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 truncate tabular-nums">
                    {isSelfPaced
                      ? 'Continuous Selar access'
                      : `${draftCohort.start} – ${draftCohort.end}`}
                  </p>
                </>
              );
            })()}
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Waitlist Capture
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {activeTallyCourses.length > 0 ? 'Tally Active' : adminWaitlists.length}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              {activeTallyCourses.length > 0
                ? `${activeTallyCourses.length} Tally popup · ${adminWaitlists.length} fallback`
                : `Across ${courses.length} course${courses.length === 1 ? '' : 's'}`}
            </p>
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Free Lessons
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {publishedLessonsCount}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              Published previews
            </p>
          </div>
        </div>

        {/* Top Sub-Navigation & Seed Control */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:inline-flex items-center gap-1.5 p-1.5 bg-[#1C1D1B] border border-[#353734] rounded-xl w-full lg:w-auto">
            {(
              [
                { id: 'courses', label: `Courses CMS (${courses.length})` },
                {
                  id: 'cohorts',
                  label:
                    adminWaitlists.length > 0
                      ? `Cohorts & Waitlist (${adminWaitlists.length})`
                      : 'Cohorts & Waitlist',
                },
                { id: 'settings', label: 'Site Settings' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAdminSubTab(sub.id)}
                className={`px-3 sm:px-4 py-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer text-center ${
                  adminSubTab === sub.id
                    ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                    : 'text-[#A2A6A0] hover:text-white hover:bg-[#292B27]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            {isFirestoreSeeded && confirmSeedReset ? (
              <>
                <button
                  type="button"
                  disabled={syncingSeed}
                  onClick={() => void handleSeedSync()}
                  className="px-4 py-2 text-xs font-semibold rounded-full bg-[#FF7B7B] text-[#222320] hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {syncingSeed ? 'Syncing...' : 'Confirm Overwrite Seed'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSeedReset(false)}
                  className="px-3 py-2 text-xs text-[#A2A6A0] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isFirestoreSeeded) {
                    setConfirmSeedReset(true);
                  } else {
                    void handleSeedSync();
                  }
                }}
                disabled={syncingSeed}
                className="w-full lg:w-auto px-5 py-2.5 text-xs font-semibold rounded-full border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer text-center whitespace-normal sm:whitespace-nowrap"
              >
                {syncingSeed
                  ? 'Syncing...'
                  : isFirestoreSeeded
                    ? 'Reset / Sync Initial Seed to Firestore'
                    : 'Publish Initial Schema to Firestore'}
              </button>
            )}
          </div>
        </div>

        {/* SUB-TAB 1: SITE SETTINGS */}
        {adminSubTab === 'settings' && (
          <form
            onSubmit={handleSaveSiteSettings}
            className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono text-[#D4FF3A] mb-1">site_settings/global</p>
                <h1 className="font-display text-2xl font-semibold text-white">
                  Global Brand, Ecosystem &amp; Links
                </h1>
              </div>
              {settingsDirty && (
                <span className="text-[11px] font-mono text-[#D4FF3A]">Unsaved changes</span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Global Tagline
                </label>
                <input
                  type="text"
                  required
                  value={draftSettings.tagline}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({ ...draftSettings, tagline: e.target.value });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Current Year
                </label>
                <input
                  type="text"
                  required
                  value={draftSettings.current_year}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({ ...draftSettings, current_year: e.target.value });
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Highlighted Course Slug
                </label>
                <select
                  value={draftSettings.featured_course_slug}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      featured_course_slug: e.target.value,
                    });
                  }}
                  className={inputClass}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.title} ({c.slug}) [{c.published ? 'Published' : 'Draft'}]
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Free Community Invite URL (WhatsApp / Discord / Tally)
                </label>
                <input
                  type="url"
                  value={draftSettings.community_url}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({ ...draftSettings, community_url: e.target.value });
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Founder Portfolio URL
                </label>
                <input
                  type="url"
                  value={draftSettings.founder_portfolio_url}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      founder_portfolio_url: e.target.value,
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Founder Bio Proof Highlight
                </label>
                <input
                  type="text"
                  value={draftSettings.founder_bio_highlight}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      founder_bio_highlight: e.target.value,
                    });
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#353734]">
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Ecosystem: Learn Status
                </label>
                <input
                  type="text"
                  value={draftSettings.ecosystem.learn_status}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        learn_status: e.target.value,
                      },
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Ecosystem: Community Status
                </label>
                <input
                  type="text"
                  value={draftSettings.ecosystem.community_status}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        community_status: e.target.value,
                      },
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                  Ecosystem: Labs Status
                </label>
                <input
                  type="text"
                  value={draftSettings.ecosystem.labs_status}
                  onChange={(e) => {
                    setSettingsDirty(true);
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        labs_status: e.target.value,
                      },
                    });
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-[#353734]">
              {(['instagram', 'x', 'linkedin', 'youtube'] as const).map((net) => (
                <div key={net}>
                  <label className="block text-xs font-medium capitalize text-[#DFE2E2] mb-1">
                    {net} URL
                  </label>
                  <input
                    type="text"
                    value={draftSettings.social_links[net]}
                    onChange={(e) => {
                      setSettingsDirty(true);
                      setDraftSettings({
                        ...draftSettings,
                        social_links: {
                          ...draftSettings.social_links,
                          [net]: e.target.value,
                        },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
              ))}
            </div>

            <NoticeBanner notice={settingsNotice} />

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
            >
              {savingSettings ? 'Saving Settings...' : 'Save Site Settings'}
            </button>
          </form>
        )}

        {/* SUB-TAB 2: POLYMORPHIC COURSES CMS */}
        {adminSubTab === 'courses' && (
          <form
            onSubmit={handleSaveCourse}
            className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 space-y-8"
          >
            <div className="space-y-4 pb-6 border-b border-[#353734]">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="flex-1 max-w-md">
                  <label className="block text-xs font-mono text-[#D4FF3A] mb-1.5">
                    Select Course Document (courses/{'{id}'})
                  </label>
                  <select
                    value={isCreatingNew ? '__new__' : selectedCourseId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      if (nextId === '__new__' || nextId === selectedCourseId) return;
                      if (courseDirty) {
                        setPendingCourseSwitchId(nextId);
                        return;
                      }
                      const chosen = courses.find((c) => c.id === nextId);
                      setIsCreatingNew(false);
                      setCourseDirty(false);
                      setPendingCourseSwitchId(null);
                      setCustomIdTouched(false);
                      setCustomSlugTouched(false);
                      setConfirmDeleteId(null);
                      setSelectedCourseId(nextId);
                      if (chosen) setDraftCourse(chosen);
                      setCourseNotice(null);
                    }}
                    className={inputClass}
                  >
                    {isCreatingNew && (
                      <option value="__new__">
                        Draft: {draftCourse.title} ({draftCourse.id}) [unsaved]
                      </option>
                    )}
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.sort_order} · {c.title} [{c.status}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-end">
                  {!isCreatingNew && draftCourse.slug && (
                    <a
                      href={`/courses/${draftCourse.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-full border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-[#D4FF3A] transition-colors"
                    >
                      <span>Preview</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {isCreatingNew ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingNew(false);
                        setCourseDirty(false);
                        setPendingCourseSwitchId(null);
                        setCustomIdTouched(false);
                        setCustomSlugTouched(false);
                        const fallback = courses[0];
                        if (fallback) {
                          setSelectedCourseId(fallback.id);
                          setDraftCourse(fallback);
                        }
                        setCourseNotice({
                          kind: 'success',
                          text: 'Discarded unsaved course draft.',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-full border border-[#353734] text-[#A2A6A0] hover:text-white transition-colors cursor-pointer"
                    >
                      <span>Cancel Draft</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const nextOrder =
                            Math.max(0, ...courses.map((c) => c.sort_order || 0)) + 1;
                          const created = createBlankCourse(nextOrder);
                          setIsCreatingNew(true);
                          setCourseDirty(true);
                          setPendingCourseSwitchId(null);
                          setCustomIdTouched(false);
                          setCustomSlugTouched(false);
                          setConfirmDeleteId(null);
                          setSelectedCourseId(created.id);
                          setDraftCourse(created);
                          setCourseNotice({
                            kind: 'success',
                            text: 'Editing new course draft. Title auto-generates ID, URL slug, and linked cohort.',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-full border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Course</span>
                      </button>

                      {courses.length > 1 &&
                        (confirmDeleteId === draftCourse.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deletingCourse}
                              onClick={() => void handleDeleteCourse(draftCourse.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-full bg-[#FF7B7B] text-[#222320] hover:opacity-90 transition-opacity cursor-pointer"
                            >
                              <span>{deletingCourse ? 'Deleting...' : 'Confirm Delete'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-3 py-2 text-xs text-[#A2A6A0] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(draftCourse.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-full border border-[#353734] text-[#FF7B7B] hover:border-[#FF7B7B] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Course</span>
                          </button>
                        ))}
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={savingCourse}
                    className="px-4 py-2.5 text-xs font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {savingCourse ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>

              {pendingCourseSwitchId && (
                <div className="rounded-xl border border-[#FF7B7B]/45 bg-[#2A1D1D]/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#FF9B9B] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[#FF7B7B]" />
                    <span>
                      You have unsaved edits on &ldquo;{draftCourse.title}&rdquo;. Discard them and switch courses?
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = courses.find((c) => c.id === pendingCourseSwitchId);
                        setIsCreatingNew(false);
                        setCourseDirty(false);
                        setPendingCourseSwitchId(null);
                        setCustomIdTouched(false);
                        setCustomSlugTouched(false);
                        setConfirmDeleteId(null);
                        setSelectedCourseId(pendingCourseSwitchId);
                        if (chosen) setDraftCourse(chosen);
                        setCourseNotice(null);
                      }}
                      className="px-3 py-1.5 rounded-full bg-[#FF7B7B] text-[#222320] font-semibold cursor-pointer"
                    >
                      Discard &amp; Switch
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingCourseSwitchId(null)}
                      className="px-3 py-1.5 rounded-full border border-[#353734] text-[#DFE2E2] hover:text-white cursor-pointer"
                    >
                      Keep Editing
                    </button>
                  </div>
                </div>
              )}

              <nav
                aria-label="Course editor sections"
                className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#1C1D1B] border border-[#353734]"
              >
                {(
                  [
                    ['course-sec-identity', '1. Identity'],
                    ['course-sec-pricing', '2. Pricing & Selar'],
                    ['course-sec-problem', '3. Problem'],
                    ['course-sec-deliverables', '4. Deliverables'],
                    ['course-sec-lesson', '5. Free Lesson'],
                    ['course-sec-curriculum', '6. Curriculum'],
                    ['course-sec-policies', '7. Policies & Showcase'],
                  ] as const
                ).map(([anchorId, label]) => (
                  <button
                    key={anchorId}
                    type="button"
                    onClick={() =>
                      document
                        .getElementById(anchorId)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="px-2.5 py-1.5 text-[11px] font-mono rounded-lg text-[#A2A6A0] hover:text-[#D4FF3A] hover:bg-[#292B27] transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>

            {/* 1. Identity & Status */}
            <div id="course-sec-identity" className="space-y-4 scroll-mt-20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  1. Identity, Routing &amp; Dynamic Status
                </h2>
                {courseDirty && (
                  <span className="text-[11px] font-mono text-[#D4FF3A]">
                    Unsaved edits in draft
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Document ID {isCreatingNew ? '(auto-derived from title)' : '(locked)'}
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={!isCreatingNew}
                    value={draftCourse.id}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setCustomIdTouched(true);
                      setDraftCourse({ ...draftCourse, id: e.target.value });
                    }}
                    className={`${inputClass} ${!isCreatingNew ? 'opacity-70 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    URL Slug {isCreatingNew && '(auto-derived)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={draftCourse.slug}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setCustomSlugTouched(true);
                      setDraftCourse({ ...draftCourse, slug: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={draftCourse.sort_order}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        sort_order: Number(e.target.value) || 1,
                      });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={draftCourse.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      setCourseDirty(true);
                      setDraftCourse((prev) => {
                        const derived = slugifyTitle(nextTitle);
                        const nextSlug =
                          isCreatingNew && !customSlugTouched && derived ? derived : prev.slug;
                        const nextId =
                          isCreatingNew && !customIdTouched && derived ? derived : prev.id;
                        const nextLessonSlug =
                          isCreatingNew && !customSlugTouched && derived
                            ? `${derived}-preview`
                            : prev.free_lesson.slug;
                        return {
                          ...prev,
                          title: nextTitle,
                          id: nextId,
                          slug: nextSlug,
                          free_lesson: { ...prev.free_lesson, slug: nextLessonSlug },
                        };
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Track</label>
                  <input
                    type="text"
                    required
                    value={draftCourse.track}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, track: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Subtitle</label>
                <input
                  type="text"
                  required
                  value={draftCourse.subtitle}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({ ...draftCourse, subtitle: e.target.value });
                  }}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-[#A2A6A0]">
                  Cover Image URL (optional — accepts https://... or local /assets/... path)
                </label>
                <input
                  type="text"
                  value={draftCourse.cover_image_url || ''}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({ ...draftCourse, cover_image_url: e.target.value });
                  }}
                  placeholder="https://... or /assets/aistudio/cover.png"
                  className={inputClass}
                />
                {(() => {
                  const previewSrc = safeMediaHref(draftCourse.cover_image_url);
                  if (!previewSrc) return null;
                  return (
                    <div className="pt-1 flex items-center gap-3">
                      <StudioImage
                        src={previewSrc}
                        alt={draftCourse.title || 'Course cover preview'}
                        aspectClass="aspect-[16/9]"
                        className="w-36 shrink-0"
                      />
                      <span className="text-[11px] font-mono text-[#A2A6A0] break-all">
                        Preview: {previewSrc}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">CTA State (status)</label>
                  <select
                    value={draftCourse.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as CourseStatus;
                      setCourseDirty(true);
                      setDraftCourse((prev) => ({
                        ...prev,
                        status: nextStatus,
                        delivery_mode:
                          nextStatus === 'self_paced'
                            ? 'self_paced'
                            : prev.delivery_mode === 'self_paced'
                              ? 'live_cohort'
                              : prev.delivery_mode,
                        cohort_number:
                          nextStatus === 'self_paced' ? null : prev.cohort_number ?? 1,
                      }));
                    }}
                    className={inputClass}
                  >
                    <option value="waitlist">waitlist — Waitlist Open</option>
                    <option value="early_bird">early_bird — Early-Bird Registration Open</option>
                    <option value="standard">standard — Registration Open (Standard)</option>
                    <option value="self_paced">self_paced — Self-Paced (Start Anytime)</option>
                    <option value="closed">closed — Registration Closed (In Session)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Delivery Mode (auto-synced)
                  </label>
                  <select
                    value={draftCourse.delivery_mode}
                    onChange={(e) => {
                      const nextMode = e.target.value as DeliveryMode;
                      setCourseDirty(true);
                      setDraftCourse((prev) => ({
                        ...prev,
                        delivery_mode: nextMode,
                        status:
                          nextMode === 'self_paced'
                            ? 'self_paced'
                            : prev.status === 'self_paced'
                              ? 'waitlist'
                              : prev.status,
                        cohort_number:
                          nextMode === 'self_paced' ? null : prev.cohort_number ?? 1,
                      }));
                    }}
                    className={inputClass}
                  >
                    <option value="live_cohort">live_cohort</option>
                    <option value="self_paced">self_paced</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Cohort Number</label>
                  <input
                    type="number"
                    value={draftCourse.cohort_number ?? ''}
                    onChange={(e) => {
                      setCourseDirty(true);
                      const num = e.target.value === '' ? null : Number(e.target.value);
                      setDraftCourse({
                        ...draftCourse,
                        cohort_number: num,
                        next_cohort_number: num !== null ? num + 1 : draftCourse.next_cohort_number,
                      });
                    }}
                    placeholder="null if self-paced"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Next Cohort Number</label>
                  <input
                    type="number"
                    value={draftCourse.next_cohort_number ?? ''}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        next_cohort_number:
                          e.target.value === '' ? null : Number(e.target.value),
                      });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Date Range</label>
                  <input
                    type="text"
                    value={draftCourse.date_range}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, date_range: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Launch Window</label>
                  <input
                    type="text"
                    value={draftCourse.launch_window}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, launch_window: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Duration Label</label>
                  <input
                    type="text"
                    value={draftCourse.duration_label}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, duration_label: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Format Label</label>
                  <input
                    type="text"
                    value={draftCourse.format_label}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, format_label: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Next Release Note</label>
                <input
                  type="text"
                  value={draftCourse.next_release_note}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({ ...draftCourse, next_release_note: e.target.value });
                  }}
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.published}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, published: e.target.checked });
                    }}
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Published on public site</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.has_detail_page}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, has_detail_page: e.target.checked });
                    }}
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Show View Syllabus detail page</span>
                </label>
              </div>
            </div>

            {/* 2. Pricing & Selar Checkout Links */}
            <div id="course-sec-pricing" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  2. Public Pricing &amp; Selar Checkout Links
                </h2>
                <p className="text-xs text-[#A2A6A0] mt-1">
                  Display prices on course cards and paste your Selar checkout URL for direct
                  enrollment when the course is open or self-paced.
                </p>
              </div>

              <div className="flex flex-wrap gap-6 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.pricing.is_announced}
                    onChange={(e) => updateCoursePricing({ is_announced: e.target.checked })}
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Show public pricing on cards &amp; syllabus page</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    NGN Early-Bird (display)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_early_bird}
                    onChange={(e) => updateCoursePricing({ ngn_early_bird: e.target.value })}
                    placeholder="₦20,000"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4FF3A] font-medium mb-1">
                    NGN Standard (Public)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_standard}
                    onChange={(e) => updateCoursePricing({ ngn_standard: e.target.value })}
                    placeholder="₦25,000"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    USD Standard (Gumroad)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.usd_standard}
                    onChange={(e) => updateCoursePricing({ usd_standard: e.target.value })}
                    placeholder="$20"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#353734] bg-[#222320] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-white">
                    Selar Checkout URL (Direct Purchase Link)
                  </label>
                  <span className="text-[11px] font-mono text-[#D4FF3A]">
                    {draftCourse.pricing.selar_url.trim() ? 'Selar link active ✓' : 'Not set'}
                  </span>
                </div>
                <input
                  type="url"
                  value={draftCourse.pricing.selar_url}
                  onChange={(e) => updateCoursePricing({ selar_url: e.target.value })}
                  placeholder="https://selar.co/..."
                  className={inputClass}
                />
                <p className="text-[11px] text-[#A2A6A0]">
                  Visitors click straight through to this Selar page whenever the course status is{' '}
                  <strong className="text-white">early_bird</strong>,{' '}
                  <strong className="text-white">standard</strong>, or{' '}
                  <strong className="text-white">self_paced</strong>.
                </p>
                {(draftCourse.status === 'early_bird' ||
                  draftCourse.status === 'standard' ||
                  draftCourse.status === 'self_paced') &&
                  !draftCourse.pricing.selar_url.trim() && (
                    <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Status is open for registration, but no Selar URL is set yet. Public CTAs
                        will fall back to the waitlist modal until you paste a Selar link.
                      </span>
                    </div>
                  )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs text-[#A2A6A0]">
                      Waitlist Tally / Form URL (opens Tally popup)
                    </label>
                    {extractTallyFormId(draftCourse.pricing.waitlist_url) && (
                      <span className="text-[11px] font-mono text-[#D4FF3A]">
                        Tally popup ({extractTallyFormId(draftCourse.pricing.waitlist_url)}) ✓
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={draftCourse.pricing.waitlist_url}
                    onChange={(e) => updateCoursePricing({ waitlist_url: e.target.value })}
                    placeholder="https://tally.so/r/Qo5v6g (leave blank for built-in form)"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Gumroad International USD URL (leave blank to hide Gumroad)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.gumroad_url}
                    onChange={(e) => updateCoursePricing({ gumroad_url: e.target.value })}
                    placeholder="Leave blank when Gumroad is disabled"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            {/* 3. Problem Block */}
            <div id="course-sec-problem" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <h2 className="font-display text-lg font-semibold text-white">3. The Problem Block</h2>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Problem Heading</label>
                <input
                  type="text"
                  value={draftCourse.problem.heading}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      problem: { ...draftCourse.problem, heading: e.target.value },
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">
                  Paragraphs (one per line)
                </label>
                <textarea
                  rows={4}
                  value={draftCourse.problem.paragraphs.join('\n')}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      problem: {
                        ...draftCourse.problem,
                        paragraphs: e.target.value.split('\n'),
                      },
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Core Shift Statement</label>
                <input
                  type="text"
                  value={draftCourse.problem.core_shift_statement}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      problem: {
                        ...draftCourse.problem,
                        core_shift_statement: e.target.value,
                      },
                    });
                  }}
                  className={inputClass}
                />
              </div>
            </div>

            {/* 4. Deliverables */}
            <div id="course-sec-deliverables" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  4. Course Deliverables ({draftCourse.deliverables.length})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      deliverables: [
                        ...draftCourse.deliverables,
                        { title: 'New Deliverable', description: '', artifact_type: 'website' },
                      ],
                    });
                  }}
                  className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                >
                  + Add Deliverable
                </button>
              </div>

              <div className="space-y-3">
                {draftCourse.deliverables.map((deliv, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-[#222320] border border-[#353734] grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
                  >
                    <input
                      type="text"
                      value={deliv.title}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.deliverables];
                        next[idx] = { ...deliv, title: e.target.value };
                        setDraftCourse({ ...draftCourse, deliverables: next });
                      }}
                      placeholder="Title"
                      className={`${inputClass} md:col-span-4`}
                    />
                    <select
                      value={deliv.artifact_type}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.deliverables];
                        next[idx] = {
                          ...deliv,
                          artifact_type: e.target.value as ArtifactType,
                        };
                        setDraftCourse({ ...draftCourse, deliverables: next });
                      }}
                      className={`${inputClass} md:col-span-2`}
                    >
                      <option value="website">website</option>
                      <option value="database">database</option>
                      <option value="workflow">workflow</option>
                      <option value="script">script</option>
                      <option value="toolkit">toolkit</option>
                    </select>
                    <input
                      type="text"
                      value={deliv.description}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.deliverables];
                        next[idx] = { ...deliv, description: e.target.value };
                        setDraftCourse({ ...draftCourse, deliverables: next });
                      }}
                      placeholder="Description"
                      className={`${inputClass} md:col-span-5`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCourseDirty(true);
                        setDraftCourse({
                          ...draftCourse,
                          deliverables: draftCourse.deliverables.filter((_, i) => i !== idx),
                        });
                      }}
                      aria-label="Remove deliverable"
                      className="md:col-span-1 h-10 flex items-center justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Free Lesson Settings */}
            <div id="course-sec-lesson" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-white">
                  5. Attached Free Lesson (/lessons/{draftCourse.free_lesson.slug})
                </h2>
                <div className="flex items-center gap-4">
                  {!isCreatingNew &&
                    draftCourse.free_lesson.is_published &&
                    draftCourse.free_lesson.slug && (
                      <a
                        href={`/lessons/${draftCourse.free_lesson.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-[#D4FF3A] hover:underline"
                      >
                        <span>Preview Lesson</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCourse.free_lesson.is_published}
                      onChange={(e) => {
                        setCourseDirty(true);
                        setDraftCourse({
                          ...draftCourse,
                          free_lesson: {
                            ...draftCourse.free_lesson,
                            is_published: e.target.checked,
                          },
                        });
                      }}
                      className="w-4 h-4 accent-[#D4FF3A]"
                    />
                    <span>Published</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Lesson Slug</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.slug}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, slug: e.target.value },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Badge Kicker</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.badge}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, badge: e.target.value },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Duration</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.duration}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, duration: e.target.value },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Lesson Title</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.title}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, title: e.target.value },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Video URL (YouTube / Loom / MP4)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.video_url}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, video_url: e.target.value },
                      });
                    }}
                    placeholder="https://..."
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Lesson Subtitle</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.subtitle}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, subtitle: e.target.value },
                      });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Checklist Download URL (optional — leave blank for built-in checklist)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.checklist_download_url || ''}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: {
                          ...draftCourse.free_lesson,
                          checklist_download_url: e.target.value,
                        },
                      });
                    }}
                    placeholder="https://..."
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Free Lesson Key Takeaways */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#DFE2E2]">
                    Key Takeaways ({draftCourse.free_lesson.key_takeaways.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: {
                          ...draftCourse.free_lesson,
                          key_takeaways: [
                            ...draftCourse.free_lesson.key_takeaways,
                            { title: '', description: '' },
                          ],
                        },
                      });
                    }}
                    className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                  >
                    + Add Takeaway
                  </button>
                </div>
                {draftCourse.free_lesson.key_takeaways.map((kt, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={kt.title}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.free_lesson.key_takeaways];
                        next[idx] = { ...kt, title: e.target.value };
                        setDraftCourse({
                          ...draftCourse,
                          free_lesson: { ...draftCourse.free_lesson, key_takeaways: next },
                        });
                      }}
                      placeholder="Takeaway title"
                      className={`${inputClass} md:col-span-4`}
                    />
                    <input
                      type="text"
                      value={kt.description}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.free_lesson.key_takeaways];
                        next[idx] = { ...kt, description: e.target.value };
                        setDraftCourse({
                          ...draftCourse,
                          free_lesson: { ...draftCourse.free_lesson, key_takeaways: next },
                        });
                      }}
                      placeholder="Takeaway explanation"
                      className={`${inputClass} md:col-span-7`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCourseDirty(true);
                        setDraftCourse({
                          ...draftCourse,
                          free_lesson: {
                            ...draftCourse.free_lesson,
                            key_takeaways: draftCourse.free_lesson.key_takeaways.filter(
                              (_, i) => i !== idx
                            ),
                          },
                        });
                      }}
                      aria-label="Remove takeaway"
                      className="md:col-span-1 flex justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Free Lesson Copy-Paste Resource */}
              <div className="pt-2 space-y-2">
                <span className="block text-xs font-mono text-[#DFE2E2]">
                  Copy-Paste Prompt / Resource Block (optional)
                </span>
                <input
                  type="text"
                  value={draftCourse.free_lesson.copy_paste_resource?.label || ''}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      free_lesson: {
                        ...draftCourse.free_lesson,
                        copy_paste_resource: {
                          label: e.target.value,
                          content: draftCourse.free_lesson.copy_paste_resource?.content || '',
                        },
                      },
                    });
                  }}
                  placeholder="Block label (e.g. Portfolio Hero Critique Prompt)"
                  className={inputClass}
                />
                <textarea
                  rows={3}
                  value={draftCourse.free_lesson.copy_paste_resource?.content || ''}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      free_lesson: {
                        ...draftCourse.free_lesson,
                        copy_paste_resource: {
                          label:
                            draftCourse.free_lesson.copy_paste_resource?.label ||
                            'Copy-Paste Resource',
                          content: e.target.value,
                        },
                      },
                    });
                  }}
                  placeholder="Paste prompt or checklist text students can copy..."
                  className={inputClass}
                />
              </div>
            </div>

            {/* 6. Curriculum Groups */}
            <div id="course-sec-curriculum" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  6. Curriculum &amp; Build Schedule
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      curriculum: [
                        ...draftCourse.curriculum,
                        {
                          group_label: `Module ${draftCourse.curriculum.length + 1}`,
                          items: [],
                        },
                      ],
                    });
                  }}
                  className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                >
                  + Add Group / Week
                </button>
              </div>

              <div className="space-y-4">
                {draftCourse.curriculum.map((grp, gIdx) => (
                  <div
                    key={gIdx}
                    className="p-4 rounded-xl bg-[#222320] border border-[#353734] space-y-3"
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3">
                      <input
                        type="text"
                        value={grp.group_label}
                        onChange={(e) => {
                          setCourseDirty(true);
                          const next = [...draftCourse.curriculum];
                          next[gIdx] = { ...grp, group_label: e.target.value };
                          setDraftCourse({ ...draftCourse, curriculum: next });
                        }}
                        className={`${inputClass} min-w-0 flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCourseDirty(true);
                          const next = [...draftCourse.curriculum];
                          next[gIdx] = {
                            ...grp,
                            items: [
                              ...grp.items,
                              {
                                step_label: `Step ${grp.items.length + 1}`,
                                title: '',
                                summary: '',
                                deliverable_output: '',
                              },
                            ],
                          };
                          setDraftCourse({ ...draftCourse, curriculum: next });
                        }}
                        className="text-xs font-mono text-[#D4FF3A] whitespace-nowrap cursor-pointer"
                      >
                        + Add Step
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCourseDirty(true);
                          setDraftCourse({
                            ...draftCourse,
                            curriculum: draftCourse.curriculum.filter((_, i) => i !== gIdx),
                          });
                        }}
                        aria-label="Remove group"
                        className="text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {grp.items.map((item, iIdx) => (
                        <div
                          key={iIdx}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center pt-2 border-t border-[#353734]/60"
                        >
                          <input
                            type="text"
                            value={item.step_label}
                            onChange={(e) => {
                              setCourseDirty(true);
                              const next = [...draftCourse.curriculum];
                              const items = [...grp.items];
                              items[iIdx] = { ...item, step_label: e.target.value };
                              next[gIdx] = { ...grp, items };
                              setDraftCourse({ ...draftCourse, curriculum: next });
                            }}
                            placeholder="Day 1"
                            className={`${inputClass} md:col-span-2`}
                          />
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => {
                              setCourseDirty(true);
                              const next = [...draftCourse.curriculum];
                              const items = [...grp.items];
                              items[iIdx] = { ...item, title: e.target.value };
                              next[gIdx] = { ...grp, items };
                              setDraftCourse({ ...draftCourse, curriculum: next });
                            }}
                            placeholder="Step title"
                            className={`${inputClass} md:col-span-3`}
                          />
                          <input
                            type="text"
                            value={item.summary}
                            onChange={(e) => {
                              setCourseDirty(true);
                              const next = [...draftCourse.curriculum];
                              const items = [...grp.items];
                              items[iIdx] = { ...item, summary: e.target.value };
                              next[gIdx] = { ...grp, items };
                              setDraftCourse({ ...draftCourse, curriculum: next });
                            }}
                            placeholder="Summary"
                            className={`${inputClass} md:col-span-4`}
                          />
                          <input
                            type="text"
                            value={item.deliverable_output || ''}
                            onChange={(e) => {
                              setCourseDirty(true);
                              const next = [...draftCourse.curriculum];
                              const items = [...grp.items];
                              items[iIdx] = { ...item, deliverable_output: e.target.value };
                              next[gIdx] = { ...grp, items };
                              setDraftCourse({ ...draftCourse, curriculum: next });
                            }}
                            placeholder="Output"
                            className={`${inputClass} md:col-span-2`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCourseDirty(true);
                              const next = [...draftCourse.curriculum];
                              next[gIdx] = {
                                ...grp,
                                items: grp.items.filter((_, idx) => idx !== iIdx),
                              };
                              setDraftCourse({ ...draftCourse, curriculum: next });
                            }}
                            aria-label="Remove curriculum step"
                            className="md:col-span-1 flex justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 7. Prerequisites, Policies, FAQs & Testimonials */}
            <div id="course-sec-policies" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <h2 className="font-display text-lg font-semibold text-white">
                7. Prerequisites, Policies, FAQs &amp; Alumni Showcase
              </h2>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">
                  Prerequisites (one per line)
                </label>
                <textarea
                  rows={3}
                  value={draftCourse.prerequisites.join('\n')}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({
                      ...draftCourse,
                      prerequisites: e.target.value.split('\n'),
                    });
                  }}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Hosting Cost Note</label>
                  <textarea
                    rows={2}
                    value={draftCourse.hosting_cost_note}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, hosting_cost_note: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Refund Policy</label>
                  <textarea
                    rows={2}
                    value={draftCourse.refund_policy}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, refund_policy: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* FAQs */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#DFE2E2]">
                    FAQs ({draftCourse.faqs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        faqs: [...draftCourse.faqs, { question: '', answer: '' }],
                      });
                    }}
                    className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                  >
                    + Add FAQ
                  </button>
                </div>
                {draftCourse.faqs.map((faq, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={faq.question}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.faqs];
                        next[idx] = { ...faq, question: e.target.value };
                        setDraftCourse({ ...draftCourse, faqs: next });
                      }}
                      placeholder="Question"
                      className={`${inputClass} md:col-span-5`}
                    />
                    <input
                      type="text"
                      value={faq.answer}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.faqs];
                        next[idx] = { ...faq, answer: e.target.value };
                        setDraftCourse({ ...draftCourse, faqs: next });
                      }}
                      placeholder="Answer"
                      className={`${inputClass} md:col-span-6`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCourseDirty(true);
                        setDraftCourse({
                          ...draftCourse,
                          faqs: draftCourse.faqs.filter((_, i) => i !== idx),
                        });
                      }}
                      aria-label="Remove FAQ"
                      className="md:col-span-1 flex justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Student Showcase / Testimonials */}
              <div className="pt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#DFE2E2]">
                    Student Showcase / Testimonials ({draftCourse.testimonials.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseDirty(true);
                      setDraftCourse({
                        ...draftCourse,
                        testimonials: [
                          ...draftCourse.testimonials,
                          {
                            student_name: '',
                            role_or_school: '',
                            cohort_number: draftCourse.cohort_number || 1,
                            quote: '',
                            live_project_url: '',
                          },
                        ],
                      });
                    }}
                    className="text-xs font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                  >
                    + Add Alumni Showcase
                  </button>
                </div>
                {draftCourse.testimonials.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#222320] border border-[#353734] grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={t.student_name}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.testimonials];
                        next[idx] = { ...t, student_name: e.target.value };
                        setDraftCourse({ ...draftCourse, testimonials: next });
                      }}
                      placeholder="Student Name"
                      className={`${inputClass} md:col-span-3`}
                    />
                    <input
                      type="text"
                      value={t.role_or_school}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.testimonials];
                        next[idx] = { ...t, role_or_school: e.target.value };
                        setDraftCourse({ ...draftCourse, testimonials: next });
                      }}
                      placeholder="School / Role"
                      className={`${inputClass} md:col-span-3`}
                    />
                    <input
                      type="text"
                      value={t.live_project_url || ''}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.testimonials];
                        next[idx] = { ...t, live_project_url: e.target.value };
                        setDraftCourse({ ...draftCourse, testimonials: next });
                      }}
                      placeholder="https://live-site.com"
                      className={`${inputClass} md:col-span-5`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCourseDirty(true);
                        setDraftCourse({
                          ...draftCourse,
                          testimonials: draftCourse.testimonials.filter((_, i) => i !== idx),
                        });
                      }}
                      aria-label="Remove testimonial"
                      className="md:col-span-1 flex justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={t.quote}
                      onChange={(e) => {
                        setCourseDirty(true);
                        const next = [...draftCourse.testimonials];
                        next[idx] = { ...t, quote: e.target.value };
                        setDraftCourse({ ...draftCourse, testimonials: next });
                      }}
                      placeholder="Student quote..."
                      className={`${inputClass} md:col-span-12`}
                    />
                  </div>
                ))}
              </div>
            </div>

            <NoticeBanner notice={courseNotice} />

            <button
              type="submit"
              disabled={savingCourse}
              className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
            >
              {savingCourse ? 'Saving Course...' : `Save "${draftCourse.title}" to Firestore`}
            </button>
          </form>
        )}

        {/* SUB-TAB 3: COHORTS & WAITLIST */}
        {adminSubTab === 'cohorts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            <div className="lg:col-span-6 bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 h-fit space-y-5">
              {/* All Cohorts Switcher Strip */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#A2A6A0]">
                    All Cohorts ({cohorts.length})
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingCohort}
                      onClick={() => void handleCreateNextCohort(linkedCohortCourse)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-lg border border-[#D4FF3A]/50 text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Cohort</span>
                    </button>
                    {cohorts.length > 1 &&
                      (confirmDeleteCohortId === draftCohort.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingCohort}
                            onClick={() => void handleDeleteEmptyCohort(draftCohort.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[#FF7B7B] text-[#222320] cursor-pointer"
                          >
                            {deletingCohort ? '...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCohortId(null)}
                            className="px-2 py-1 text-[11px] text-[#A2A6A0] hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCohortId(draftCohort.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-lg border border-[#353734] text-[#FF7B7B] hover:border-[#FF7B7B] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete Cohort</span>
                        </button>
                      ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cohorts.map((ch) => {
                    const chCourse = courses.find((c) => c.id === ch.courseId);
                    const isActive = ch.id === draftCohort.id;
                    const chSelfPaced =
                      ch.status === 'self-paced' ||
                      chCourse?.delivery_mode === 'self_paced' ||
                      chCourse?.status === 'self_paced';
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          if (ch.id === selectedCohortId) return;
                          if (cohortDirty) {
                            setPendingCohortSwitchId(ch.id);
                            return;
                          }
                          setPendingCohortSwitchId(null);
                          setSelectedCohortId(ch.id);
                          setDraftCohort(ch);
                          setCohortDirty(false);
                          setConfirmDeleteCohortId(null);
                          setCohortNotice(null);
                        }}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#D4FF3A] bg-[#2A2F1E]/50'
                            : 'border-[#353734] bg-[#222320] hover:border-[#555852]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {ch.name}
                          </span>
                          <span
                            className={`text-[10px] font-mono uppercase ${
                              ch.status === 'open' || ch.status === 'self-paced'
                                ? 'text-[#D4FF3A]'
                                : ch.status === 'full'
                                  ? 'text-[#FF7B7B]'
                                  : 'text-[#A2A6A0]'
                            }`}
                          >
                            {ch.status === 'full' ? 'closed' : ch.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A2A6A0] truncate tabular-nums">
                          {(chCourse?.title || ch.courseId).split(':')[0]} ·{' '}
                          {chSelfPaced ? 'Self-paced' : ch.start}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {pendingCohortSwitchId && (
                <div className="rounded-xl border border-[#FF7B7B]/45 bg-[#2A1D1D]/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#FF9B9B] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[#FF7B7B]" />
                    <span>
                      You have unsaved edits on &ldquo;{draftCohort.name}&rdquo;. Discard them and switch cohorts?
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const chosen = cohorts.find((c) => c.id === pendingCohortSwitchId);
                        setCohortDirty(false);
                        setPendingCohortSwitchId(null);
                        setConfirmDeleteCohortId(null);
                        setSelectedCohortId(pendingCohortSwitchId);
                        if (chosen) setDraftCohort(chosen);
                        setCohortNotice(null);
                      }}
                      className="px-3 py-1.5 rounded-full bg-[#FF7B7B] text-[#222320] font-semibold cursor-pointer"
                    >
                      Discard &amp; Switch
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingCohortSwitchId(null)}
                      className="px-3 py-1.5 rounded-full border border-[#353734] text-[#DFE2E2] hover:text-white cursor-pointer"
                    >
                      Keep Editing
                    </button>
                  </div>
                </div>
              )}

              <div className="pb-5 border-b border-[#353734] flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-[#D4FF3A]">
                    cohorts/{draftCohort.id} · {linkedCohortCourse.title}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {draftCohort.name} &amp; Private Links
                  </h2>
                </div>

                {cohorts.length > 1 && (
                  <select
                    aria-label="Select Cohort"
                    value={selectedCohortId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      if (nextId === selectedCohortId) return;
                      if (cohortDirty) {
                        setPendingCohortSwitchId(nextId);
                        return;
                      }
                      const chosen = cohorts.find((c) => c.id === nextId);
                      if (chosen) {
                        setPendingCohortSwitchId(null);
                        setSelectedCohortId(chosen.id);
                        setDraftCohort(chosen);
                        setCohortDirty(false);
                        setConfirmDeleteCohortId(null);
                        setCohortNotice(null);
                      }
                    }}
                    className="px-3 py-2 text-xs rounded-xl border border-[#353734] bg-[#222320] text-[#DFE2E2] focus:border-[#D4FF3A] focus:outline-none"
                  >
                    {cohorts.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name} ({ch.courseId})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <form onSubmit={handleSaveCohortAdmin} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Cohort status
                    </label>
                    <select
                      value={draftCohort.status}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({
                          ...draftCohort,
                          status: e.target.value as Cohort['status'],
                        });
                      }}
                      className={inputClass}
                    >
                      <option value="open">Open (Accepting registrations)</option>
                      <option value="waitlist">Waitlist</option>
                      <option value="full">Closed / Waitlist Next Cohort</option>
                      <option value="planned">Planned</option>
                      <option value="self-paced">Self-paced</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Cohort name
                    </label>
                    <input
                      type="text"
                      value={draftCohort.name}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({ ...draftCohort, name: e.target.value });
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Start date
                    </label>
                    <input
                      type="text"
                      value={draftCohort.start}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({ ...draftCohort, start: e.target.value });
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      End date
                    </label>
                    <input
                      type="text"
                      value={draftCohort.end}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({ ...draftCohort, end: e.target.value });
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Session count
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={draftCohort.sessionCount}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({
                          ...draftCohort,
                          sessionCount: Math.min(30, Math.max(1, Number(e.target.value) || 4)),
                        });
                      }}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Early-bird opens
                    </label>
                    <input
                      type="text"
                      value={draftCohort.earlyBird.opens}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({
                          ...draftCohort,
                          earlyBird: { ...draftCohort.earlyBird, opens: e.target.value },
                        });
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Early-bird closes
                    </label>
                    <input
                      type="text"
                      value={draftCohort.earlyBird.closes}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({
                          ...draftCohort,
                          earlyBird: { ...draftCohort.earlyBird, closes: e.target.value },
                        });
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                    Live session dates
                  </label>
                  <input
                    type="text"
                    value={draftCohort.sessionDates}
                    onChange={(e) => {
                      setCohortDirty(true);
                      setDraftCohort({ ...draftCohort, sessionDates: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#DFE2E2]">
                      Private WhatsApp / Discord group invite link
                    </label>
                    <span className="text-[11px] font-mono text-[#D4FF3A]">
                      {draftGroupLink.trim().length >= 8 ? 'Configured ✓' : 'Not set'}
                    </span>
                  </div>
                  <input
                    type="url"
                    value={draftGroupLink}
                    onChange={(e) => {
                      setCohortDirty(true);
                      setDraftGroupLink(e.target.value);
                    }}
                    placeholder="https://chat.whatsapp.com/..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                    Live Session URL (Zoom / Google Meet — optional)
                  </label>
                  <input
                    type="url"
                    value={draftLiveSessionLink}
                    onChange={(e) => {
                      setCohortDirty(true);
                      setDraftLiveSessionLink(e.target.value);
                    }}
                    placeholder="https://meet.google.com/... or https://zoom.us/..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                    Pre-Work Checklist Note (optional — shared with enrolled cohort)
                  </label>
                  <textarea
                    rows={2}
                    value={draftPreWorkNote}
                    onChange={(e) => {
                      setCohortDirty(true);
                      setDraftPreWorkNote(e.target.value);
                    }}
                    placeholder="Gather 3-5 clean project visuals, narrative notes, and laptop ready..."
                    className={inputClass}
                  />
                </div>

                <div className="flex flex-wrap gap-6 pt-1 text-xs text-[#DFE2E2]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCohort.featured}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({ ...draftCohort, featured: e.target.checked });
                      }}
                      className="w-4 h-4 accent-[#D4FF3A]"
                    />
                    <span>Primary / Featured Cohort</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCohort.isPublic}
                      onChange={(e) => {
                        setCohortDirty(true);
                        setDraftCohort({ ...draftCohort, isPublic: e.target.checked });
                      }}
                      className="w-4 h-4 accent-[#D4FF3A]"
                    />
                    <span>Publicly visible on site</span>
                  </label>
                </div>

                <NoticeBanner notice={cohortNotice} />

                <button
                  type="submit"
                  disabled={savingCohort}
                  className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
                >
                  {savingCohort ? 'Updating Firestore...' : 'Save Cohort Operations'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-6 space-y-6">
              {activeTallyCourses.length > 0 && (
                <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-[#D4FF3A] mb-1">
                        Primary Waitlist Integration
                      </p>
                      <h3 className="font-display text-lg font-semibold text-white">
                        Tally Popup Submissions
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs text-[#A2A6A0] leading-relaxed">
                    Waitlist signups for courses below are collected directly in Tally via popup and
                    stored in your Tally dashboard.
                  </p>
                  <div className="space-y-2">
                    {activeTallyCourses.map(({ course, formId }) => (
                      <div
                        key={course.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#222320] border border-[#353734] text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">{course.title}</p>
                          <p className="text-[11px] font-mono text-[#A2A6A0] truncate">
                            Form ID: {formId}
                          </p>
                        </div>
                        <a
                          href={`https://tally.so/forms/${formId}/submissions`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4FF3A]/50 text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] font-medium transition-colors shrink-0"
                        >
                          <span>Open Tally</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                      {filteredWaitlists.length}
                      {filteredWaitlists.length !== adminWaitlists.length
                        ? ` of ${adminWaitlists.length}`
                        : ''}{' '}
                      in Firestore
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      {activeTallyCourses.length > 0
                        ? 'Fallback / Built-In Waitlist Entries'
                        : 'Waitlist Signups'}
                    </h3>
                  </div>

                  {adminWaitlists.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportWaitlistCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-[#353734] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[#D4FF3A]" />
                      <span>CSV ({filteredWaitlists.length})</span>
                    </button>
                  )}
                </div>

                {adminWaitlists.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#7A7E78] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={waitlistSearch}
                        onChange={(e) => setWaitlistSearch(e.target.value)}
                        placeholder="Search waitlist by name, email, or studio..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none"
                      />
                    </div>
                    {courses.length > 1 && (
                      <select
                        aria-label="Filter waitlist by course"
                        value={courseFilterId}
                        onChange={(e) => setCourseFilterId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] focus:border-[#D4FF3A] focus:outline-none"
                      >
                        <option value="all">All Courses</option>
                        {courses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title.split(':')[0]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <NoticeBanner notice={waitlistNotice} />

                {filteredWaitlists.length === 0 ? (
                  <p className="text-xs text-[#A2A6A0]">
                    {adminWaitlists.length === 0
                      ? activeTallyCourses.length > 0
                        ? 'No fallback entries stored in Firestore. Check Tally above for popup signups.'
                        : 'No waitlist entries yet.'
                      : 'No waitlist entries match your search.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#353734] max-h-64 overflow-y-auto">
                    {filteredWaitlists.map((item) => {
                      const rowCourse = courses.find((c) => c.id === item.courseId);
                      return (
                        <div key={item.id} className="py-2.5 text-xs space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <p className="font-medium text-white">
                                {item.name} · {item.level}
                              </p>
                              {courses.length > 1 && rowCourse && (
                                <span className="text-[10px] font-mono text-[#A2A6A0]">
                                  · {rowCourse.title.split(':')[0]}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-[#D4FF3A] tabular-nums">
                                {item.projectsReady} projects
                              </span>
                              {item.id &&
                                (confirmDeleteWaitlistId === item.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingWaitlistId === item.id}
                                      onClick={() => void handleDeleteWaitlistRow(item.id!)}
                                      className="px-2 py-0.5 rounded bg-[#FF7B7B] text-[#222320] text-[10px] font-semibold cursor-pointer"
                                    >
                                      {deletingWaitlistId === item.id ? '...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteWaitlistId(null)}
                                      className="px-1 text-[10px] text-[#A2A6A0] hover:text-white cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteWaitlistId(item.id!)}
                                    aria-label={`Delete waitlist entry for ${item.name}`}
                                    className="p-1 rounded border border-[#353734] text-[#A2A6A0] hover:text-[#FF7B7B] hover:border-[#FF7B7B] cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                ))}
                            </div>
                          </div>
                          <p className="text-[#A2A6A0]">
                            {item.email} · {item.whatsapp} · {item.schoolOrStudio}
                          </p>
                          <p className="text-[#A2A6A0] line-clamp-2">{item.biggestStruggle}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
