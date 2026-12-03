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
  updateDoc,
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
  type AccessCodeDocument,
  type Cohort,
  type CohortPrivate,
  type CourseDocument,
  type Enrollment,
  type MemberProgress,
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

interface EnrollmentFormInput {
  enrollmentId?: string;
  cohortId: string;
  courseId: string;
  tierId: string;
  tierName: string;
  tierType?:
    | 'standard_full'
    | 'early_bird_full'
    | 'standard_installment'
    | 'early_bird_installment'
    | 'paystack';
  isWaitlisted?: boolean;
  accessCodeUsed?: string;
  name: string;
  email: string;
  whatsapp: string;
  level: string;
  schoolOrStudio: string;
  projectsReady: string;
  paymentPlan: 'full' | 'installment';
  paymentStatus?: 'confirmed' | 'deposit_paid';
  installmentStage?: 'full' | 'deposit' | 'balance';
  parentReference?: string;
  balanceRemaining?: string;
  paymentReference?: string;
  amountPaid?: string;
  acceptedTerms: boolean;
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
  userEnrollments: Enrollment[];
  userWaitlists: WaitlistEntry[];
  adminWaitlists: WaitlistEntry[];
  adminEnrollments: Enrollment[];
  adminAccessCodes: AccessCodeDocument[];
  memberProgress: MemberProgress | null;
  cohortPrivate: CohortPrivate | null;
  loadingCatalog: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  submitWaitlist: (input: WaitlistFormInput) => Promise<void>;
  submitEnrollment: (input: EnrollmentFormInput) => Promise<void>;
  settleInstallmentEnrollment: (depositDocId: string) => Promise<void>;
  toggleOnboardingStep: (cohortId: string, stepId: string) => Promise<void>;
  toggleDayComplete: (cohortId: string, day: number) => Promise<void>;
  updateLiveSiteUrl: (cohortId: string, url: string) => Promise<void>;
  seedFirestoreCatalog: () => Promise<void>;
  updateSiteSettings: (settings: SiteSettings) => Promise<void>;
  saveCourseDocument: (course: CourseDocument) => Promise<string>;
  deleteCourseDocument: (courseId: string) => Promise<void>;
  saveAccessCode: (accessCode: Omit<AccessCodeDocument, 'createdAt' | 'updatedAt'>, isNew?: boolean) => Promise<void>;
  deleteAccessCode: (codeId: string) => Promise<void>;
  updateCohort: (cohort: Cohort) => Promise<void>;
  updateCohortPrivate: (priv: CohortPrivate) => Promise<void>;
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
    sealed_group_link: typeof raw.sealed_group_link === 'string' ? raw.sealed_group_link : '',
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
    problem: raw.problem?.heading ? raw.problem : fallback.problem,
    deliverables: Array.isArray(raw.deliverables) ? raw.deliverables : fallback.deliverables,
    curriculum: Array.isArray(raw.curriculum) ? raw.curriculum : fallback.curriculum,
    free_lesson: raw.free_lesson?.title ? raw.free_lesson : fallback.free_lesson,
    pricing: raw.pricing?.ngn_standard ? raw.pricing : fallback.pricing,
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
  const [userEnrollments, setUserEnrollments] = useState<Enrollment[]>([]);
  const [userWaitlists, setUserWaitlists] = useState<WaitlistEntry[]>([]);
  const [adminWaitlists, setAdminWaitlists] = useState<WaitlistEntry[]>([]);
  const [adminEnrollments, setAdminEnrollments] = useState<Enrollment[]>([]);
  const [adminAccessCodes, setAdminAccessCodes] = useState<AccessCodeDocument[]>([]);
  const [adminEnrollmentsLoaded, setAdminEnrollmentsLoaded] = useState(false);
  const [adminCodesLoaded, setAdminCodesLoaded] = useState(false);
  const [memberProgress, setMemberProgress] = useState<MemberProgress | null>(null);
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
          setCohorts(cohortsSnap.docs.map((d) => d.data() as Cohort));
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
      setUserEnrollments([]);
      setUserWaitlists([]);
      setAdminWaitlists([]);
      setAdminEnrollments([]);
      setAdminAccessCodes([]);
      setAdminEnrollmentsLoaded(false);
      setAdminCodesLoaded(false);
      setMemberProgress(null);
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
            setCohorts(snap.docs.map((d) => d.data() as Cohort));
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
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'waitlistEntries/admin')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'enrollments'),
          (snap) => {
            setAdminEnrollments(snap.docs.map((d) => ({ ...(d.data() as Enrollment), id: d.id })));
            setAdminEnrollmentsLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'enrollments/admin')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'accessCodes'),
          (snap) => {
            setAdminAccessCodes(
              snap.docs.map((d) => ({ ...(d.data() as AccessCodeDocument), id: d.id }))
            );
            setAdminCodesLoaded(true);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'accessCodes/admin')
        )
      );
    } else {
      setAdminEnrollmentsLoaded(false);
      setAdminCodesLoaded(false);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, user, isAdmin, featuredCohort.id, seedFirestoreCatalog]);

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
          setCohortPrivate(INITIAL_COHORT_PRIVATE);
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

  const submitEnrollment = useCallback(async (input: EnrollmentFormInput) => {
    const guestId = sanitizeId(
      auth.currentUser?.uid || `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    );
    const enrollmentId = sanitizeId(
      input.enrollmentId ||
        (input.paymentReference
          ? `enr_paystack_${input.paymentReference}`
          : `enr_${guestId}_${input.cohortId}_${Date.now()}`)
    );
    const resolvedStage =
      input.installmentStage || (input.paymentPlan === 'installment' ? 'deposit' : 'full');
    const resolvedStatus =
      input.paymentStatus ||
      (resolvedStage === 'balance' || input.paymentPlan === 'full' ? 'confirmed' : 'deposit_paid');

    const payload: Record<string, unknown> = {
      userId: guestId,
      cohortId: clamp(input.cohortId, 64),
      courseId: clamp(input.courseId, 80),
      tierId: clamp(input.tierId, 40),
      tierName: clamp(input.tierName, 60),
      name: clamp(input.name, 80),
      email: clamp(input.email, 160),
      whatsapp: clamp(input.whatsapp || 'Pending', 30),
      level: clamp(input.level || 'Student', 60),
      schoolOrStudio: clamp(input.schoolOrStudio || 'Paystack Checkout', 120),
      projectsReady: clamp(input.projectsReady || '3', 30),
      paymentPlan: input.paymentPlan,
      paymentStatus: resolvedStatus,
      installmentStage: resolvedStage,
      acceptedTerms: true,
      createdAt: serverTimestamp(),
    };
    if (input.tierType) {
      payload.tierType = input.tierType;
    }
    if (typeof input.isWaitlisted === 'boolean') {
      payload.isWaitlisted = input.isWaitlisted;
    }
    if (input.accessCodeUsed) {
      payload.accessCodeUsed = clamp(input.accessCodeUsed, 64);
    }
    if (input.parentReference) {
      payload.parentReference = clamp(input.parentReference, 100);
    }
    if (input.balanceRemaining) {
      payload.balanceRemaining = clamp(input.balanceRemaining, 40);
    }
    if (input.paymentReference) {
      payload.paymentReference = clamp(input.paymentReference, 100);
    }
    if (input.amountPaid) {
      payload.amountPaid = clamp(input.amountPaid, 40);
    }

    try {
      await setDoc(doc(db, 'enrollments', enrollmentId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `enrollments/${enrollmentId}`);
    }
  }, []);

  const settleInstallmentEnrollment = useCallback(async (depositDocId: string) => {
    const safeId = sanitizeId(depositDocId);
    if (!safeId) return;
    try {
      await updateDoc(doc(db, 'enrollments', safeId), {
        paymentStatus: 'confirmed',
        balanceRemaining: '₦0 (Settled)',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrollments/${safeId}`);
    }
  }, []);

  const toggleOnboardingStep = useCallback(
    async (cohortId: string, stepId: string) => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const progressId = sanitizeId(`${currentUser.uid}_${cohortId}`);
      const currentSteps = memberProgress?.onboardingSteps ?? [];
      const nextSteps = currentSteps.includes(stepId)
        ? currentSteps.filter((s) => s !== stepId)
        : [...currentSteps, stepId];

      try {
        await setDoc(doc(db, 'memberProgress', progressId), {
          userId: currentUser.uid,
          cohortId,
          onboardingSteps: nextSteps.slice(0, 10),
          completedDays: memberProgress?.completedDays ?? [],
          liveSiteUrl: memberProgress?.liveSiteUrl ?? '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `memberProgress/${progressId}`);
      }
    },
    [memberProgress]
  );

  const toggleDayComplete = useCallback(
    async (cohortId: string, day: number) => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const progressId = sanitizeId(`${currentUser.uid}_${cohortId}`);
      const currentDays = memberProgress?.completedDays ?? [];
      const nextDays = currentDays.includes(day)
        ? currentDays.filter((d) => d !== day)
        : [...currentDays, day].sort((a, b) => a - b);

      try {
        await setDoc(doc(db, 'memberProgress', progressId), {
          userId: currentUser.uid,
          cohortId,
          onboardingSteps: memberProgress?.onboardingSteps ?? [],
          completedDays: nextDays.slice(0, 20),
          liveSiteUrl: memberProgress?.liveSiteUrl ?? '',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `memberProgress/${progressId}`);
      }
    },
    [memberProgress]
  );

  const updateLiveSiteUrl = useCallback(
    async (cohortId: string, url: string) => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const progressId = sanitizeId(`${currentUser.uid}_${cohortId}`);
      try {
        await setDoc(doc(db, 'memberProgress', progressId), {
          userId: currentUser.uid,
          cohortId,
          onboardingSteps: memberProgress?.onboardingSteps ?? [],
          completedDays: memberProgress?.completedDays ?? [],
          liveSiteUrl: clamp(url, 240),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `memberProgress/${progressId}`);
      }
    },
    [memberProgress]
  );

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
    try {
      await setDoc(doc(db, 'courses', safeId), {
        id: safeId,
        slug: clamp(course.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        title: clamp(course.title, 140),
        subtitle: clamp(course.subtitle, 300),
        track: clamp(course.track, 120),
        sort_order: Number(course.sort_order) || 1,
        has_detail_page: Boolean(course.has_detail_page),
        published: Boolean(course.published),
        cover_image_url: clamp(course.cover_image_url || '', 400),
        sealed_group_link: clamp(course.sealed_group_link || '', 600),
        status: course.status,
        delivery_mode: course.delivery_mode,
        cohort_number: course.cohort_number === null ? null : Number(course.cohort_number),
        next_cohort_number:
          course.next_cohort_number === null ? null : Number(course.next_cohort_number),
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
        free_lesson: course.free_lesson,
        pricing: course.pricing,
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

  const saveAccessCode = useCallback(
    async (accessCode: Omit<AccessCodeDocument, 'createdAt' | 'updatedAt'>, isNew?: boolean) => {
      const safeCode = accessCode.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
      if (safeCode.length < 4) {
        throw new Error('Access code must be at least 4 uppercase letters or numbers.');
      }
      const ref = doc(db, 'accessCodes', safeCode);
      const existingMatch = adminAccessCodes.find((item) => item.id === safeCode);
      const payload: Record<string, unknown> = {
        id: safeCode,
        code: safeCode,
        courseId: sanitizeId(accessCode.courseId),
        cohortId: sanitizeId(accessCode.cohortId),
        tierType: accessCode.tierType,
        isWaitlisted: Boolean(accessCode.isWaitlisted),
        paymentPlan: accessCode.paymentPlan,
        amountLabel: clamp(accessCode.amountLabel, 40),
        balanceLabel: clamp(accessCode.balanceLabel || '', 40),
        balanceKobo: Math.max(0, Math.round(Number(accessCode.balanceKobo) || 0)),
        amountKobo: Math.max(100, Math.round(Number(accessCode.amountKobo) || 0)),
        maxUses: Math.max(0, Math.round(Number(accessCode.maxUses) || 0)),
        usedCount: Math.max(0, Math.round(Number(accessCode.usedCount) || 0)),
        active: Boolean(accessCode.active),
        paystackFallbackUrl: clamp(accessCode.paystackFallbackUrl || '', 300),
        updatedAt: serverTimestamp(),
      };
      if (isNew || !existingMatch?.createdAt) {
        payload.createdAt = serverTimestamp();
      } else {
        payload.createdAt = existingMatch.createdAt;
      }

      try {
        await setDoc(ref, payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `accessCodes/${safeCode}`);
      }
    },
    [adminAccessCodes]
  );

  const deleteAccessCode = useCallback(async (codeId: string) => {
    const safeCode = codeId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
    try {
      await deleteDoc(doc(db, 'accessCodes', safeCode));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `accessCodes/${safeCode}`);
    }
  }, []);

  const updateCohort = useCallback(async (cohort: Cohort) => {
    try {
      await setDoc(doc(db, 'cohorts', cohort.id), {
        ...cohort,
        name: clamp(cohort.name, 80),
        start: clamp(cohort.start, 60),
        end: clamp(cohort.end, 60),
        seatsLeft: Math.min(cohort.seatsLeft, cohort.capacity),
        sessionDates: clamp(cohort.sessionDates, 200),
        depositPrice: clamp(cohort.depositPrice, 40),
        balancePrice: clamp(cohort.balancePrice, 40),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `cohorts/${cohort.id}`);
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

  const adminDataReady = Boolean(user && isAdmin && adminEnrollmentsLoaded && adminCodesLoaded);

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
    userEnrollments,
    userWaitlists,
    adminWaitlists,
    adminEnrollments,
    adminAccessCodes,
    memberProgress,
    cohortPrivate,
    loadingCatalog,
    signInWithGoogle,
    signOutUser,
    submitWaitlist,
    submitEnrollment,
    settleInstallmentEnrollment,
    toggleOnboardingStep,
    toggleDayComplete,
    updateLiveSiteUrl,
    seedFirestoreCatalog,
    updateSiteSettings,
    saveCourseDocument,
    deleteCourseDocument,
    saveAccessCode,
    deleteAccessCode,
    updateCohort,
    updateCohortPrivate,
  };

  return <FoundryContext.Provider value={value}>{children}</FoundryContext.Provider>;
}

export function useFoundry() {
  const ctx = useContext(FoundryContext);
  if (!ctx) throw new Error('useFoundry must be used within FoundryProvider');
  return ctx;
}
