export type CourseStatus = 'waitlist' | 'early_bird' | 'standard' | 'self_paced' | 'closed';

export type DeliveryMode = 'live_cohort' | 'self_paced';

export type ArtifactType = 'website' | 'database' | 'workflow' | 'script' | 'toolkit';

export interface SiteSettings {
  id?: string;
  tagline: string;
  current_year: string;
  founder_portfolio_url: string;
  founder_bio_highlight: string;
  community_url: string;
  featured_course_slug: string;
  ecosystem: {
    learn_status: string;
    community_status: string;
    labs_status: string;
  };
  social_links: {
    instagram: string;
    x: string;
    linkedin: string;
    youtube: string;
  };
  updatedAt?: unknown;
}

export interface CourseProblem {
  heading: string;
  paragraphs: string[];
  core_shift_statement: string;
}

export interface CourseDeliverable {
  title: string;
  description: string;
  artifact_type: ArtifactType;
}

export interface CourseCurriculumItem {
  step_label: string;
  title: string;
  summary: string;
  deliverable_output?: string;
}

export interface CourseCurriculumGroup {
  group_label: string;
  items: CourseCurriculumItem[];
}

export interface CourseFreeLesson {
  is_published: boolean;
  slug: string;
  badge: string;
  title: string;
  subtitle: string;
  video_url: string;
  duration: string;
  key_takeaways: { title: string; description: string }[];
  copy_paste_resource?: { label: string; content: string };
  checklist_download_url?: string;
}

export interface CoursePricing {
  is_announced: boolean;
  ngn_early_bird: string;
  ngn_standard: string;
  usd_standard: string;
  waitlist_url: string;
  selar_url: string;
  gumroad_url: string;
}

export interface CourseFaq {
  question: string;
  answer: string;
}

export interface CourseTestimonial {
  student_name: string;
  role_or_school: string;
  cohort_number: number;
  quote: string;
  live_project_url?: string;
}

export interface CourseDocument {
  // Identity & Routing
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  track: string;
  sort_order: number;
  has_detail_page: boolean;
  published: boolean;
  cover_image_url?: string;

  // Dynamic State & Cohort Metadata
  status: CourseStatus;
  delivery_mode: DeliveryMode;
  cohort_number: number | null;
  next_cohort_number: number | null;
  date_range: string;
  launch_window: string;
  duration_label: string;
  format_label: string;
  seat_cap: string;
  early_bird_limit: string;
  next_release_note: string;

  // Dynamic Problem Block
  problem: CourseProblem;

  // Dynamic Deliverables / Objects
  deliverables: CourseDeliverable[];

  // Dynamic Curriculum (Supports Weeks, Modules, or Phases)
  curriculum: CourseCurriculumGroup[];

  // Dynamic Free Lesson (Per Course)
  free_lesson: CourseFreeLesson;

  // Dynamic Pricing & Selar Checkout Links
  pricing: CoursePricing;

  // Dynamic Prerequisites, Policies, FAQs & Testimonials
  prerequisites: string[];
  hosting_cost_note: string;
  refund_policy: string;
  faqs: CourseFaq[];
  testimonials: CourseTestimonial[];
  updatedAt?: unknown;
}

// Cohort & CohortPrivate for schedule, capacity, and private session links
export interface Cohort {
  id: string;
  courseId: string;
  name: string;
  status: 'open' | 'waitlist' | 'full' | 'planned' | 'self-paced';
  start: string;
  end: string;
  capacity: number;
  seatsLeft: number;
  sessionCount: number;
  sessionDates: string;
  earlyBird: {
    active: boolean;
    limit: number;
    seatsLeft: number;
    opens: string;
    closes: string;
  };
  tiers: {
    id: string;
    name: string;
    price: string;
    description: string;
    closes: string;
    limit: number;
    active: boolean;
  }[];
  depositPrice: string;
  balancePrice: string;
  featured: boolean;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface CohortPrivate {
  cohortId: string;
  communityGroupLink: string;
  liveSessionLink?: string;
  preWorkChecklistNote?: string;
  updatedAt?: unknown;
}

export interface WaitlistEntry {
  id?: string;
  userId: string;
  courseId: string;
  name: string;
  email: string;
  whatsapp: string;
  level: string;
  schoolOrStudio: string;
  hasPortfolioSite: boolean;
  biggestStruggle: string;
  projectsReady: string;
  createdAt?: unknown;
}

export interface DynamicCtaCopy {
  navLabel: string;
  primaryLabel: string;
  primaryActionType: 'waitlist' | 'enroll_early' | 'enroll_standard' | 'self_paced' | 'closed_waitlist';
  primaryExternalUrl: string;
  secondaryLabel: string;
  secondaryRoute: 'lesson' | 'lessons';
  secondaryExternalUrl: string;
  internationalLabel?: string;
  internationalUrl?: string;
  microCopy: string;
}

export function resolveCourseCohort(
  course: CourseDocument,
  cohorts: Cohort[]
): Cohort | undefined {
  const matches = cohorts.filter((ch) => ch.courseId === course.id);
  if (matches.length === 0) return undefined;
  return (
    matches.find((ch) => ch.featured) ||
    (course.cohort_number !== null
      ? matches.find((ch) => ch.name.toLowerCase().includes(`cohort ${course.cohort_number}`))
      : undefined) ||
    matches[0]
  );
}

export function getDynamicCtaCopy(course: CourseDocument, cohort?: Cohort): DynamicCtaCopy {
  const cohortNum = course.cohort_number ?? 1;
  const nextNum = course.next_cohort_number ?? cohortNum + 1;
  const isLiveOpen =
    course.delivery_mode === 'live_cohort' &&
    (course.status === 'early_bird' || course.status === 'standard');
  const isSoldOut = Boolean(isLiveOpen && cohort && cohort.status === 'full');

  if (isSoldOut) {
    return {
      navLabel: `Cohort ${cohortNum} Closed · Waitlist`,
      primaryLabel: `Cohort ${cohortNum} Closed · Join Cohort ${nextNum} Waitlist`,
      primaryActionType: 'closed_waitlist',
      primaryExternalUrl: course.pricing.waitlist_url,
      secondaryLabel: 'Watch Free Lesson →',
      secondaryRoute: 'lesson',
      secondaryExternalUrl: '',
      microCopy: `Cohort ${cohortNum} is currently closed. Join the Cohort ${nextNum} waitlist for priority notice when the next cohort opens.`,
    };
  }

  switch (course.status) {
    case 'waitlist':
      return {
        navLabel: `Join Cohort ${cohortNum} Waitlist`,
        primaryLabel: `Join Cohort ${cohortNum} Waitlist`,
        primaryActionType: 'waitlist',
        primaryExternalUrl: course.pricing.waitlist_url,
        secondaryLabel: 'Watch Free Lesson →',
        secondaryRoute: 'lesson',
        secondaryExternalUrl: '',
        microCopy: `Cohort ${cohortNum} runs ${course.date_range}. Join the waitlist for priority early-bird access and the free mini-lesson.`,
      };
    case 'early_bird':
    case 'standard': {
      const selarUrl = course.pricing.selar_url?.trim() || '';
      const gumroadUrl = course.pricing.gumroad_url?.trim() || '';
      const hasGumroad = /^https?:\/\//i.test(gumroadUrl);
      const earlyBirdActive =
        course.status === 'early_bird' && Boolean(course.pricing.ngn_early_bird?.trim());
      const displayPrice = (
        earlyBirdActive ? course.pricing.ngn_early_bird : course.pricing.ngn_standard
      )?.trim();
      const scheduleNote =
        course.delivery_mode === 'live_cohort'
          ? `Cohort ${cohortNum} (${course.date_range})`
          : course.duration_label;
      const statePrefix = earlyBirdActive ? 'Early-Bird Open' : 'Registration Open';
      return {
        navLabel: earlyBirdActive
          ? `Early-Bird Open · Cohort ${cohortNum}`
          : `Registration Open · Cohort ${cohortNum}`,
        primaryLabel: displayPrice
          ? `${statePrefix} · Register on Selar (${displayPrice})`
          : `${statePrefix} · Register on Selar`,
        primaryActionType: earlyBirdActive ? 'enroll_early' : 'enroll_standard',
        primaryExternalUrl: selarUrl,
        secondaryLabel: 'Watch Free Lesson →',
        secondaryRoute: 'lesson',
        secondaryExternalUrl: '',
        ...(hasGumroad
          ? {
              internationalLabel: `Outside Nigeria? Gumroad (${course.pricing.usd_standard})`,
              internationalUrl: gumroadUrl,
            }
          : {}),
        microCopy: `${scheduleNote}. Instant registration and access delivery via Selar.`,
      };
    }
    case 'self_paced': {
      const selarUrl = course.pricing.selar_url?.trim() || '';
      const gumroadUrl = course.pricing.gumroad_url?.trim() || '';
      const hasGumroad = /^https?:\/\//i.test(gumroadUrl);
      const standardPrice = course.pricing.ngn_standard?.trim();
      return {
        navLabel: 'Self-Paced · Start Anytime',
        primaryLabel: standardPrice
          ? `Self-Paced · Buy on Selar (${standardPrice})`
          : 'Self-Paced · Get Instant Access on Selar',
        primaryActionType: 'self_paced',
        primaryExternalUrl: selarUrl,
        secondaryLabel: 'Watch Free Lesson →',
        secondaryRoute: 'lesson',
        secondaryExternalUrl: '',
        ...(hasGumroad
          ? {
              internationalLabel: `Outside Nigeria? Gumroad (${course.pricing.usd_standard})`,
              internationalUrl: gumroadUrl,
            }
          : {}),
        microCopy:
          'Self-paced edition. Lifetime access to recordings, templates, and prompts via Selar.',
      };
    }
    case 'closed':
      return {
        navLabel: 'Closed · Join Waitlist',
        primaryLabel: `Registration Closed · Join Cohort ${nextNum} Waitlist`,
        primaryActionType: 'closed_waitlist',
        primaryExternalUrl: course.pricing.waitlist_url,
        secondaryLabel: 'Browse Free Lessons →',
        secondaryRoute: 'lessons',
        secondaryExternalUrl: '',
        microCopy: `Cohort ${cohortNum} is currently closed / in session. ${course.next_release_note}.`,
      };
  }
}

export function getCourseStatusBadge(course: CourseDocument, cohort?: Cohort): string {
  const isLiveOpen =
    course.delivery_mode === 'live_cohort' &&
    (course.status === 'early_bird' || course.status === 'standard');
  if (isLiveOpen && cohort && cohort.status === 'full') {
    return `COHORT ${course.cohort_number ?? 1} CLOSED · COHORT ${course.next_cohort_number ?? (course.cohort_number ?? 1) + 1} WAITLIST OPEN`;
  }
  switch (course.status) {
    case 'waitlist':
      return `WAITLIST OPEN · COHORT ${course.cohort_number ?? 1} (${course.date_range})`;
    case 'early_bird':
      return `EARLY-BIRD OPEN · COHORT ${course.cohort_number ?? 1} (${course.date_range})`;
    case 'standard':
      return `REGISTRATION OPEN · COHORT ${course.cohort_number ?? 1} (${course.date_range})`;
    case 'self_paced':
      return 'SELF-PACED EDITION · START ANYTIME';
    case 'closed':
      return `REGISTRATION CLOSED · COHORT ${course.cohort_number ?? 1} IN SESSION${course.next_release_note ? ` · ${course.next_release_note.toUpperCase()}` : ''}`;
  }
}

export const ADMIN_EMAILS = [
  'officialinioluwaoladipupo@gmail.com',
  'inioluwa@ivostudio.com.ng',
];
