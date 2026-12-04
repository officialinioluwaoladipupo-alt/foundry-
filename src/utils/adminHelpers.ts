import type {
  AccessCodeTierType,
  Cohort,
  CourseDocument,
} from '../types/foundry';

export function parseNairaToKobo(raw: string): number {
  const cleaned = (raw || '').replace(/[^0-9.]/g, '');
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  const major = match ? Number(match[0]) : 0;
  if (!Number.isFinite(major) || major <= 0) return 0;
  return Math.round(major * 100);
}

export function formatNairaFromKobo(kobo: number): string {
  const major = Math.round((Number(kobo) || 0) / 100);
  return `₦${major.toLocaleString('en-NG')}`;
}

export function computeBalanceSplit(totalRaw: string, depositRaw: string) {
  const totalKobo = parseNairaToKobo(totalRaw);
  const depositKobo = parseNairaToKobo(depositRaw);
  const balanceKobo = Math.max(0, totalKobo - depositKobo);
  return {
    totalKobo,
    depositKobo,
    balanceKobo,
    balanceLabel: formatNairaFromKobo(balanceKobo),
  };
}

export function parseMaxNumberFromRange(raw: string, fallback: number): number {
  const matches = (raw || '').match(/\d+/g);
  if (!matches || matches.length === 0) return fallback;
  const nums = matches.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return fallback;
  return Math.max(...nums);
}

export function slugifyTitle(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function buildRandomCode(tierType: AccessCodeTierType): string {
  const prefix =
    tierType === 'early_bird_full'
      ? 'WL-EB'
      : tierType === 'early_bird_installment'
        ? 'WL-INST'
        : 'INST';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export function formatAdminError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = (err.message || '').trim();
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        if (/permission[-_ ]denied|missing or insufficient permissions/i.test(parsed.error)) {
          return `Firestore rejected ${parsed.operationType || 'write'} on ${parsed.path || 'record'}: check required fields and permissions.`;
        }
        return parsed.error.trim();
      }
    } catch {
      // Fall through to raw message
    }
  }
  return raw;
}

export function buildNextCohortForCourse(
  course: CourseDocument,
  existingCohorts: Cohort[]
): Cohort {
  const courseCohorts = existingCohorts.filter((c) => c.courseId === course.id);
  let maxNum = course.cohort_number ?? 1;
  for (const ch of courseCohorts) {
    const match = ch.name.match(/(\d+)/);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]) || 0);
    }
  }
  const nextNum = Math.max(1, maxNum + (courseCohorts.length > 0 ? 1 : 0));
  let candidateId = `cohort-${course.id}-${nextNum}`.slice(0, 64);
  if (existingCohorts.some((c) => c.id === candidateId)) {
    candidateId = `cohort-${course.id}-${Date.now().toString().slice(-4)}`.slice(0, 64);
  }
  const base = buildDefaultCohortForCourse({
    ...course,
    cohort_number: nextNum,
  });
  return {
    ...base,
    id: candidateId,
    name: course.status === 'self_paced' ? 'Self-Paced Edition' : `Cohort ${nextNum}`,
    status: course.status === 'self_paced' ? 'self-paced' : 'waitlist',
    featured: courseCohorts.length === 0,
  };
}

export function buildDefaultCohortForCourse(course: CourseDocument): Cohort {
  const capacity = Math.min(500, Math.max(1, parseMaxNumberFromRange(course.seat_cap, 20)));
  const ebLimit = Math.min(
    capacity,
    Math.max(0, parseMaxNumberFromRange(course.early_bird_limit, 7))
  );
  const split = computeBalanceSplit(course.pricing.ngn_standard, course.pricing.ngn_deposit);
  const cohortNum = course.cohort_number ?? 1;
  const cohortStatus: Cohort['status'] =
    course.status === 'self_paced'
      ? 'self-paced'
      : course.status === 'early_bird' || course.status === 'standard'
        ? 'open'
        : course.status === 'closed'
          ? 'full'
          : 'waitlist';
  const rawDates = (course.date_range || '').trim();
  const safeStartEnd = rawDates.length >= 3 ? rawDates.slice(0, 60) : 'TBA 2027';
  const rawFormat = (course.format_label || '').trim();
  const safeSessionDates = rawFormat.length >= 3 ? rawFormat.slice(0, 200) : '4 Live Sessions (Recorded)';

  return {
    id: `cohort-${course.id}-${cohortNum}`.slice(0, 64),
    courseId: course.id,
    name: course.status === 'self_paced' ? 'Self-Paced Edition' : `Cohort ${cohortNum}`,
    status: cohortStatus,
    start: safeStartEnd,
    end: safeStartEnd,
    capacity,
    seatsLeft: capacity,
    sessionCount: 4,
    sessionDates: safeSessionDates,
    earlyBird: {
      active: true,
      limit: ebLimit,
      seatsLeft: ebLimit,
      opens: 'Before launch',
      closes: '1 week before launch',
    },
    tiers: [
      {
        id: 'early-bird',
        name: 'Early-bird',
        price: course.pricing.ngn_early_bird || '₦20,000',
        description: 'Discounted waitlist seat.',
        closes: 'Before public open',
        limit: ebLimit,
        active: true,
      },
      {
        id: 'standard',
        name: 'Standard',
        price: course.pricing.ngn_standard || '₦25,000',
        description: 'Full cohort seat access.',
        closes: 'Cohort start',
        limit: capacity,
        active: true,
      },
    ],
    depositPrice: course.pricing.ngn_deposit || '₦15,000',
    balancePrice: split.balanceLabel,
    featured: false,
    isPublic: true,
  };
}

export function createBlankCourse(nextSortOrder: number): CourseDocument {
  const uid = `new-course-${Date.now().toString().slice(-4)}`;
  return {
    id: uid,
    slug: uid,
    title: 'New Foundry Course',
    subtitle: 'Practical digital skill training with a required working build.',
    track: 'Architecture Students & Practitioners',
    sort_order: nextSortOrder,
    has_detail_page: true,
    published: true,
    status: 'waitlist',
    delivery_mode: 'live_cohort',
    cohort_number: 1,
    next_cohort_number: 2,
    date_range: 'TBA 2027',
    launch_window: '2027',
    duration_label: '2 Weeks',
    format_label: 'Live Sessions (Recorded)',
    seat_cap: '20',
    early_bird_limit: '5–7',
    next_release_note: 'Waitlist open for Cohort 1',
    problem: {
      heading: 'Why architects struggle with this workflow.',
      paragraphs: ['Describe the core workflow bottleneck this course solves.'],
      core_shift_statement: 'What students build and ship by the end of the course.',
    },
    deliverables: [
      {
        title: 'Working Deliverable',
        description: 'Concrete output built step-by-step inside the cohort.',
        artifact_type: 'workflow',
      },
    ],
    curriculum: [
      {
        group_label: 'Module 1: Foundations',
        items: [
          {
            step_label: 'Step 1',
            title: 'Core architecture setup',
            summary: 'Set up the project structure and baseline assets.',
            deliverable_output: 'Configured project workspace',
          },
        ],
      },
    ],
    free_lesson: {
      is_published: false,
      slug: `${uid}-preview`,
      badge: 'FREE BREAKDOWN',
      title: 'Free Preview Lesson',
      subtitle: 'Watch the core architectural breakdown.',
      video_url: '',
      duration: '10 mins',
      key_takeaways: [],
    },
    sealed_group_link: '',
    pricing: {
      is_announced: false,
      ngn_early_bird: '₦20,000',
      ngn_standard: '₦25,000',
      ngn_deposit: '₦15,000',
      ngn_balance: '₦10,000',
      usd_standard: '$29–$35',
      show_installments: false,
      prefer_static_links: false,
      waitlist_url: '',
      paystack_early_url: '',
      paystack_standard_url: '',
      paystack_deposit_url: '',
      gumroad_url: '',
    },
    prerequisites: ['Laptop with reliable internet connection.'],
    hosting_cost_note: 'Built using free-tier tools.',
    refund_policy: 'Full refund up to 7 days before Live Session 1.',
    faqs: [],
    testimonials: [],
  };
}
