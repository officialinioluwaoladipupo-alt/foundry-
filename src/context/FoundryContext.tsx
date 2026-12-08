import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  INITIAL_COHORTS,
  INITIAL_COHORT_PRIVATE,
  INITIAL_COURSES,
  INITIAL_SITE_SETTINGS,
} from '../data/seedData';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ADMIN_EMAILS,
  type Cohort,
  type CohortPrivate,
  type CourseDocument,
  type SiteSettings,
  type WaitlistEntry,
} from '../types/foundry';

interface WaitlistFormInput {
  courseId: string;
  name: string;
  email: string;
  whatsapp: string;
  level: string;
  schoolOrStudio: string;
  hasPortfolioSite: boolean;
  biggestStruggle: string;
  projectsReady: string;
}

interface FoundryContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminDataReady: boolean;
  isFirestoreSeeded: boolean;
  siteSettings: SiteSettings;
  courses: CourseDocument[];
  cohorts: Cohort[];
  featuredCourse: CourseDocument;
  featuredCohort: Cohort;
  adminWaitlists: WaitlistEntry[];
  cohortPrivate: CohortPrivate | null;
  loadingCatalog: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  submitWaitlist: (input: WaitlistFormInput) => Promise<void>;
  seedFirestoreCatalog: () => Promise<void>;
  updateSiteSettings: (settings: SiteSettings) => Promise<void>;
  saveCourseDocument: (course: CourseDocument) => Promise<string>;
  deleteCourseDocument: (courseId: string) => Promise<void>;
  deleteWaitlistEntry: (entryId: string) => Promise<void>;
  updateCohort: (cohort: Cohort) => Promise<void>;
  deleteCohort: (cohortId: string) => Promise<void>;
  updateCohortPrivate: (priv: CohortPrivate) => Promise<void>;
  deleteCohortPrivate: (cohortId: string) => Promise<void>;
}

const FoundryContext = createContext<FoundryContextValue | null>(null);

function clamp(value: string, max: number): string {
  return (value || '').trim().slice(0, max);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function normalizeCourse(raw: Partial<CourseDocument>): CourseDocument | null {
  if (!raw || typeof raw.id !== 'string' || !raw.title) return null;
  const fallback =
    INITIAL_COURSES.find((c) => c.id === raw.id || c.slug === raw.slug) || INITIAL_COURSES[0];

  const validStatus = ['waitlist', 'early_bird', 'standard', 'self_paced', 'closed'].includes(
    String(raw.status)
  )
    ? (raw.status as CourseDocument['status'])
    : fallback.status;

  const rawPricing =
    raw.pricing && typeof raw.pricing === 'object'
      ? (raw.pricing as Partial<CourseDocument['pricing']>)
      : {};

  return {
    id: raw.id,
    slug: raw.slug || fallback.slug,
    title: raw.title || fallback.title,
    subtitle: raw.subtitle || fallback.subtitle,
    track: raw.track || fallback.track,
    sort_order: typeof raw.sort_order === 'number' ? raw.sort_order : fallback.sort_order,
    has_detail_page:
      typeof raw.has_detail_page === 'boolean' ? raw.has_detail_page : fallback.has_detail_page,
    published: typeof raw.published === 'boolean' ? raw.published : true,
    cover_image_url: typeof raw.cover_image_url === 'string' ? raw.cover_image_url : '',
    status: validStatus,
    delivery_mode:
      raw.delivery_mode === 'self_paced' || raw.delivery_mode === 'live_cohort'
        ? raw.delivery_mode
        : fallback.delivery_mode,
    cohort_number:
      raw.cohort_number === null || typeof raw.cohort_number === 'number'
        ? raw.cohort_number
        : fallback.cohort_number,
    next_cohort_number:
      raw.next_cohort_number === null || typeof raw.next_cohort_number === 'number'
        ? raw.next_cohort_number
        : fallback.next_cohort_number,
    date_range: typeof raw.date_range === 'string' ? raw.date_range : fallback.date_range,
    launch_window:
      typeof raw.launch_window === 'string' ? raw.launch_window : fallback.launch_window,
    duration_label:
      typeof raw.duration_label === 'string' ? raw.duration_label : fallback.duration_label,
    format_label: typeof raw.format_label === 'string' ? raw.format_label : fallback.format_label,
    seat_cap: typeof raw.seat_cap === 'string' ? raw.seat_cap : fallback.seat_cap,
    early_bird_limit:
      typeof raw.early_bird_limit === 'string' ? raw.early_bird_limit : fallback.early_bird_limit,
    next_release_note:
      typeof raw.next_release_note === 'string'
        ? raw.next_release_note
        : fallback.next_release_note,
    problem:
      raw.problem && typeof raw.problem === 'object'
        ? { ...fallback.problem, ...raw.problem }
        : fallback.problem,
    deliverables: Array.isArray(raw.deliverables) ? raw.deliverables : fallback.deliverables,
    curriculum: Array.isArray(raw.curriculum) ? raw.curriculum : fallback.curriculum,
    free_lesson:
      raw.free_lesson && typeof raw.free_lesson === 'object'
        ? {
            ...fallback.free_lesson,
            ...raw.free_lesson,
            checklist_download_url:
              raw.free_lesson.checklist_download_url === '#download-checklist'
                ? ''
                : raw.free_lesson.checklist_download_url || '',
          }
        : fallback.free_lesson,
    pricing: {
      is_announced:
        typeof rawPricing.is_announced === 'boolean'
          ? rawPricing.is_announced
          : fallback.pricing.is_announced,
      ngn_early_bird:
        typeof rawPricing.ngn_early_bird === 'string'
          ? rawPricing.ngn_early_bird
          : fallback.pricing.ngn_early_bird,
      ngn_standard:
        typeof rawPricing.ngn_standard === 'string'
          ? rawPricing.ngn_standard
          : fallback.pricing.ngn_standard,
      usd_standard:
        typeof rawPricing.usd_standard === 'string'
          ? rawPricing.usd_standard
          : fallback.pricing.usd_standard,
      waitlist_url:
        typeof rawPricing.waitlist_url === 'string' && rawPricing.waitlist_url.trim()
          ? rawPricing.waitlist_url
          : raw.id === '14-day-portfolio' || raw.slug === '14-day-portfolio'
            ? INITIAL_COURSES[0].pricing.waitlist_url
            : '',
      selar_url:
        typeof rawPricing.selar_url === 'string'
          ? rawPricing.selar_url
          : fallback.pricing.selar_url,
      gumroad_url:
        typeof rawPricing.gumroad_url === 'string'
          ? rawPricing.gumroad_url
          : fallback.pricing.gumroad_url,
    },
    prerequisites: Array.isArray(raw.prerequisites) ? raw.prerequisites : fallback.prerequisites,
    hosting_cost_note:
      typeof raw.hosting_cost_note === 'string'
        ? raw.hosting_cost_note
        : fallback.hosting_cost_note,
    refund_policy:
      typeof raw.refund_policy === 'string' ? raw.refund_policy : fallback.refund_policy,
    faqs: Array.isArray(raw.faqs) ? raw.faqs : fallback.faqs,
    testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : fallback.testimonials,
    updatedAt: raw.updatedAt,
  };
}

export function FoundryProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(INITIAL_SITE_SETTINGS);
  const [courses, setCourses] = useState<CourseDocument[]>(INITIAL_COURSES);
  const [cohorts, setCohorts] = useState<Cohort[]>(INITIAL_COHORTS);
  const [isFirestoreSeeded, setIsFirestoreSeeded] = useState(false);
  const [adminWaitlists, setAdminWaitlists] = useState<WaitlistEntry[]>([]);
  const [adminWaitlistsLoaded, setAdminWaitlistsLoaded] = useState(false);
  const [cohortPrivate, setCohortPrivate] = useState<CohortPrivate | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const seedingRef = useRef(false);

  const isAdmin = useMemo(() => {
    if (!user || !user.emailVerified || !user.email) return false;
    return ADMIN_EMAILS.includes(user.email.toLowerCase());
  }, [user]);

  const featuredCourse = useMemo(() => {
    return (
      courses.find((c) => c.slug === siteSettings.featured_course_slug) ||
      courses.find((c) => c.id === siteSettings.featured_course_slug) ||
      courses[0] ||
      INITIAL_COURSES[0]
    );
  }, [courses, siteSettings.featured_course_slug]);

  const featuredCohort = useMemo(() => {
    return (
      cohorts.find((c) => c.courseId === featuredCourse.id && c.featured) ||
      cohorts.find((c) => c.courseId === featuredCourse.id) ||
      cohorts.find((c) => c.featured) ||
      cohorts[0] ||
      INITIAL_COHORTS[0]
    );
  }, [cohorts, featuredCourse.id]);

  // Auth listener (strictly for Admin Console session state)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Initial public catalog + site_settings/global fetch for unauthenticated visitors
  useEffect(() => {
    let active = true;
    async function loadPublicCatalog() {
      try {
        const [settingsSnap, coursesSnap, cohortsSnap] = await Promise.all([
          getDoc(doc(db, 'site_settings', 'global')),
          getDocs(query(collection(db, 'courses'), where('published', '==', true))),
          getDocs(query(collection(db, 'cohorts'), where('isPublic', '==', true))),
        ]);

        if (!active) return;

        if (settingsSnap.exists()) {
          setSiteSettings({
            ...INITIAL_SITE_SETTINGS,
            ...(settingsSnap.data() as Partial<SiteSettings>),
          });
          setIsFirestoreSeeded(true);
        }

        if (!coursesSnap.empty) {
          const parsed = coursesSnap.docs
            .map((d) => normalizeCourse(d.data() as Partial<CourseDocument>))
            .filter((c): c is CourseDocument => Boolean(c));
          const hasUnified = coursesSnap.docs.some((d) => 'deliverables' in d.data());
          if (hasUnified && parsed.length > 0) {
            setCourses(parsed.sort((a, b) => a.sort_order - b.sort_order));
          }
        }

        if (!cohortsSnap.empty) {
          setCohorts(
            cohortsSnap.docs.map((d) => ({
              ...(d.data() as Cohort),
              id: (d.data() as Partial<Cohort>).id || d.id,
            }))
          );
        }
      } catch (err) {
        console.warn('Public catalog fetch notice:', err);
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }
    void loadPublicCatalog();
    return () => {
      active = false;
    };
  }, []);

  const seedFirestoreCatalog = useCallback(async () => {
    if (!user || !isAdmin || seedingRef.current) return;
    seedingRef.current = true;
    try {
      const catalogBatch = writeBatch(db);
      catalogBatch.set(doc(db, 'site_settings', 'global'), {
        ...INITIAL_SITE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      for (const course of INITIAL_COURSES) {
        catalogBatch.set(doc(db, 'courses', course.id), {
          ...course,
          updatedAt: serverTimestamp(),
        });
      }
      catalogBatch.delete(doc(db, 'courses', 'ai-for-architects'));
      catalogBatch.delete(doc(db, 'courses', 'studio-workflow-automation'));
      await catalogBatch.commit();

      const cohortBatch = writeBatch(db);
      for (const cohort of INITIAL_COHORTS) {
        cohortBatch.set(doc(db, 'cohorts', cohort.id), {
          ...cohort,
          updatedAt: serverTimestamp(),
        });
      }
      await cohortBatch.commit();

      await setDoc(doc(db, 'cohortPrivate', INITIAL_COHORT_PRIVATE.cohortId), {
        ...INITIAL_COHORT_PRIVATE,
        updatedAt: serverTimestamp(),
      });

      setIsFirestoreSeeded(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'site_settings/global');
    } finally {
      seedingRef.current = false;
    }
  }, [user, isAdmin]);

  // Authenticated live listeners
  useEffect(() => {
    if (!authReady || !user) {
      setAdminWaitlists([]);
      setAdminWaitlistsLoaded(false);
      setCohortPrivate(null);
      return;
    }

    const unsubs: Unsubscribe[] = [];

    // site_settings live sync
    unsubs.push(
      onSnapshot(
        doc(db, 'site_settings', 'global'),
        (snap) => {
          if (snap.exists()) {
            setSiteSettings({
              ...INITIAL_SITE_SETTINGS,
              ...(snap.data() as Partial<SiteSettings>),
            });
            setIsFirestoreSeeded(true);
          } else if (isAdmin) {
            void seedFirestoreCatalog();
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'site_settings/global')
      )
    );

    // courses live sync
    const coursesQuery = isAdmin
      ? collection(db, 'courses')
      : query(collection(db, 'courses'), where('published', '==', true));

    unsubs.push(
      onSnapshot(
        coursesQuery,
        (snap) => {
          if (!snap.empty) {
            const hasUnified = snap.docs.some((d) => 'deliverables' in d.data());
            if (hasUnified) {
              const parsed = snap.docs
                .map((d) => normalizeCourse(d.data() as Partial<CourseDocument>))
                .filter((c): c is CourseDocument => Boolean(c))
                .sort((a, b) => a.sort_order - b.sort_order);
              if (parsed.length > 0) setCourses(parsed);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'courses')
      )
    );

    // cohorts live sync
    const cohortsQuery = isAdmin
      ? collection(db, 'cohorts')
      : query(collection(db, 'cohorts'), where('isPublic', '==', true));

    unsubs.push(
      onSnapshot(
        cohortsQuery,
        (snap) => {
          if (!snap.empty) {
            setCohorts(
              snap.docs.map((d) => ({
                ...(d.data() as Cohort),
                id: (d.data() as Partial<Cohort>).id || d.id,
              }))
            );
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'cohorts')
      )
    );

    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'waitlistEntries'),
          (snap) => {
            setAdminWaitlists(snap.docs.map((d) => ({ ...(d.data() as WaitlistEntry), id: d.id })));
            setAdminWaitlistsLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'waitlistEntries/admin')
        )
      );
    } else {
      setAdminWaitlistsLoaded(false);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, isAdmin, seedFirestoreCatalog]);

  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setCohortPrivate(null);
      return;
    }

    const privRef = doc(db, 'cohortPrivate', featuredCohort.id);
    getDoc(privRef)
      .then((snap) => {
        if (snap.exists()) {
          setCohortPrivate(snap.data() as CohortPrivate);
        } else {
          setCohortPrivate(null);
        }
      })
      .catch((err) =>
        handleFirestoreError(err, OperationType.GET, `cohortPrivate/${featuredCohort.id}`)
      );
  }, [authReady, user, isAdmin, featuredCohort.id]);

  // One-time cleanup removing legacy Course 2 & Course 3 from Firestore when admin connects
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    try {
      if (window.localStorage.getItem('foundry_removed_c23_v1') === '1') return;
      Promise.all([
        deleteDoc(doc(db, 'courses', 'ai-for-architects')),
        deleteDoc(doc(db, 'courses', 'studio-workflow-automation')),
      ])
        .then(() => {
          window.localStorage.setItem('foundry_removed_c23_v1', '1');
        })
        .catch(() => {
          // Will retry on next admin session if offline
        });
    } catch {
      // Ignore storage availability errors
    }
  }, [authReady, user, isAdmin]);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return result.user;
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const submitWaitlist = useCallback(async (input: WaitlistFormInput) => {
    const guestId = sanitizeId(
      auth.currentUser?.uid || `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    );
    const entryId = sanitizeId(`wl_${guestId}_${input.courseId}_${Date.now()}`);
    const payload = {
      userId: guestId,
      courseId: clamp(input.courseId, 80),
      name: clamp(input.name, 80),
      email: clamp(input.email, 160),
      whatsapp: clamp(input.whatsapp, 30),
      level: clamp(input.level, 60),
      schoolOrStudio: clamp(input.schoolOrStudio, 120),
      hasPortfolioSite: Boolean(input.hasPortfolioSite),
      biggestStruggle: clamp(input.biggestStruggle, 400),
      projectsReady: clamp(input.projectsReady, 30),
      createdAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'waitlistEntries', entryId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `waitlistEntries/${entryId}`);
    }
  }, []);

  const updateSiteSettings = useCallback(async (settings: SiteSettings) => {
    try {
      await setDoc(doc(db, 'site_settings', 'global'), {
        id: 'global',
        tagline: clamp(settings.tagline, 160),
        current_year: clamp(settings.current_year, 16),
        founder_portfolio_url: clamp(settings.founder_portfolio_url, 240),
        founder_bio_highlight: clamp(settings.founder_bio_highlight, 400),
        community_url: clamp(settings.community_url, 300),
        featured_course_slug: clamp(settings.featured_course_slug, 80),
        ecosystem: {
          learn_status: clamp(settings.ecosystem.learn_status, 80),
          community_status: clamp(settings.ecosystem.community_status, 80),
          labs_status: clamp(settings.ecosystem.labs_status, 80),
        },
        social_links: {
          instagram: clamp(settings.social_links.instagram, 240),
          x: clamp(settings.social_links.x, 240),
          linkedin: clamp(settings.social_links.linkedin, 240),
          youtube: clamp(settings.social_links.youtube, 240),
        },
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'site_settings/global');
    }
  }, []);

  const saveCourseDocument = useCallback(async (course: CourseDocument): Promise<string> => {
    const safeId = sanitizeId(course.id || course.slug);
    const safeSlug =
      clamp(course.slug, 80)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || safeId;
    const safeLessonSlug =
      clamp(course.free_lesson.slug || `${safeSlug}-preview`, 80)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || `${safeSlug}-preview`;
    try {
      await setDoc(doc(db, 'courses', safeId), {
        id: safeId,
        slug: safeSlug,
        title: clamp(course.title, 140),
        subtitle: clamp(course.subtitle, 300),
        track: clamp(course.track, 120),
        sort_order: Number.isFinite(Number(course.sort_order)) ? Number(course.sort_order) : 1,
        has_detail_page: Boolean(course.has_detail_page),
        published: Boolean(course.published),
        cover_image_url: clamp(course.cover_image_url || '', 400),
        status: course.status,
        delivery_mode: course.delivery_mode,
        cohort_number:
          course.cohort_number === null || !Number.isFinite(Number(course.cohort_number))
            ? null
            : Number(course.cohort_number),
        next_cohort_number:
          course.next_cohort_number === null || !Number.isFinite(Number(course.next_cohort_number))
            ? null
            : Number(course.next_cohort_number),
        date_range: clamp(course.date_range, 100),
        launch_window: clamp(course.launch_window, 80),
        duration_label: clamp(course.duration_label, 60),
        format_label: clamp(course.format_label, 120),
        seat_cap: clamp(course.seat_cap, 40),
        early_bird_limit: clamp(course.early_bird_limit, 40),
        next_release_note: clamp(course.next_release_note, 160),
        problem: {
          heading: clamp(course.problem.heading, 240),
          paragraphs: course.problem.paragraphs.slice(0, 8),
          core_shift_statement: clamp(course.problem.core_shift_statement, 360),
        },
        deliverables: course.deliverables.slice(0, 20),
        curriculum: course.curriculum.slice(0, 15),
        free_lesson: {
          ...course.free_lesson,
          slug: safeLessonSlug,
          checklist_download_url:
            course.free_lesson.checklist_download_url === '#download-checklist'
              ? ''
              : clamp(course.free_lesson.checklist_download_url || '', 400),
        },
        pricing: {
          is_announced: Boolean(course.pricing.is_announced),
          ngn_early_bird: clamp(course.pricing.ngn_early_bird || '', 40),
          ngn_standard: clamp(course.pricing.ngn_standard || '', 40),
          usd_standard: clamp(course.pricing.usd_standard || '', 40),
          waitlist_url: clamp(course.pricing.waitlist_url || '', 400),
          selar_url: clamp(course.pricing.selar_url || '', 400),
          gumroad_url: clamp(course.pricing.gumroad_url || '', 400),
        },
        prerequisites: course.prerequisites.slice(0, 15),
        hosting_cost_note: clamp(course.hosting_cost_note, 500),
        refund_policy: clamp(course.refund_policy, 600),
        faqs: course.faqs.slice(0, 25),
        testimonials: course.testimonials.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
      return safeId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `courses/${safeId}`);
      return safeId;
    }
  }, []);

  const deleteCourseDocument = useCallback(async (courseId: string) => {
    const safeId = sanitizeId(courseId);
    try {
      await deleteDoc(doc(db, 'courses', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${safeId}`);
    }
  }, []);

  const deleteWaitlistEntry = useCallback(async (entryId: string) => {
    const safeId = sanitizeId(entryId);
    if (!safeId) return;
    try {
      await deleteDoc(doc(db, 'waitlistEntries', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `waitlistEntries/${safeId}`);
    }
  }, []);

  const updateCohort = useCallback(async (cohort: Cohort) => {
    const safeCohortId = sanitizeId(cohort.id);
    const safeCourseId = sanitizeId(cohort.courseId);
    const safeCapacity = Math.min(500, Math.max(1, Math.round(Number(cohort.capacity) || 20)));
    const safeSeatsLeft = Math.max(
      0,
      Math.min(
        Number.isFinite(Number(cohort.seatsLeft)) ? Math.round(Number(cohort.seatsLeft)) : safeCapacity,
        safeCapacity
      )
    );
    const safeSessionCount = Math.min(
      30,
      Math.max(1, Math.round(Number(cohort.sessionCount) || 4))
    );
    const safeEbLimit = Math.max(0, Math.min(safeCapacity, Math.round(Number(cohort.earlyBird?.limit) || 0)));
    const safeEbLeft = Math.max(0, Math.min(safeEbLimit, Math.round(Number(cohort.earlyBird?.seatsLeft) || 0)));
    const safeName = clamp(cohort.name, 80);
    const safeStart = clamp(cohort.start, 60);
    const safeEnd = clamp(cohort.end, 60);
    const safeSessionDates = clamp(cohort.sessionDates, 200);

    try {
      await setDoc(doc(db, 'cohorts', safeCohortId), {
        id: safeCohortId,
        courseId: safeCourseId,
        name: safeName.length >= 2 ? safeName : 'Cohort 1',
        status: cohort.status,
        start: safeStart.length >= 3 ? safeStart : 'TBA 2027',
        end: safeEnd.length >= 3 ? safeEnd : 'TBA 2027',
        capacity: safeCapacity,
        seatsLeft: safeSeatsLeft,
        sessionCount: safeSessionCount,
        sessionDates: safeSessionDates.length >= 3 ? safeSessionDates : '4 Live Sessions (Recorded)',
        earlyBird: {
          active: Boolean(cohort.earlyBird?.active),
          limit: safeEbLimit,
          seatsLeft: safeEbLeft,
          opens: clamp(cohort.earlyBird?.opens || '', 60),
          closes: clamp(cohort.earlyBird?.closes || '', 60),
        },
        tiers: Array.isArray(cohort.tiers) ? cohort.tiers.slice(0, 10) : [],
        depositPrice: clamp(cohort.depositPrice || '', 40),
        balancePrice: clamp(cohort.balancePrice || '', 40),
        featured: Boolean(cohort.featured),
        isPublic: Boolean(cohort.isPublic),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cohorts/${safeCohortId}`);
    }
  }, []);

  const deleteCohort = useCallback(async (cohortId: string) => {
    const safeId = sanitizeId(cohortId);
    if (!safeId) return;
    try {
      await deleteDoc(doc(db, 'cohorts', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cohorts/${safeId}`);
    }
  }, []);

  const updateCohortPrivate = useCallback(async (priv: CohortPrivate) => {
    try {
      await setDoc(doc(db, 'cohortPrivate', priv.cohortId), {
        cohortId: priv.cohortId,
        communityGroupLink: clamp(priv.communityGroupLink, 300),
        liveSessionLink: clamp(priv.liveSessionLink || '', 300),
        preWorkChecklistNote: clamp(priv.preWorkChecklistNote || '', 500),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cohortPrivate/${priv.cohortId}`);
    }
  }, []);

  const deleteCohortPrivate = useCallback(async (cohortId: string) => {
    const safeId = sanitizeId(cohortId);
    if (!safeId) return;
    try {
      await deleteDoc(doc(db, 'cohortPrivate', safeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `cohortPrivate/${safeId}`);
    }
  }, []);

  const adminDataReady = Boolean(user && isAdmin && adminWaitlistsLoaded);

  const value: FoundryContextValue = {
    user,
    authReady,
    isAdmin,
    adminDataReady,
    isFirestoreSeeded,
    siteSettings,
    courses,
    cohorts,
    featuredCourse,
    featuredCohort,
    adminWaitlists,
    cohortPrivate,
    loadingCatalog,
    signInWithGoogle,
    signOutUser,
    submitWaitlist,
    seedFirestoreCatalog,
    updateSiteSettings,
    saveCourseDocument,
    deleteCourseDocument,
    deleteWaitlistEntry,
    updateCohort,
    deleteCohort,
    updateCohortPrivate,
    deleteCohortPrivate,
  };

  return <FoundryContext.Provider value={value}>{children}</FoundryContext.Provider>;
}

export function useFoundry() {
  const ctx = useContext(FoundryContext);
  if (!ctx) throw new Error('useFoundry must be used within FoundryProvider');
  return ctx;
}
