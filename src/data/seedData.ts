import type {
  Cohort,
  CohortPrivate,
  CommunityPost,
  CourseDocument,
  SiteSettings,
} from '../types/foundry';

export const INITIAL_SITE_SETTINGS: SiteSettings = {
  id: 'global',
  tagline: 'Digital skills for architects who build.',
  current_year: '2027',
  founder_portfolio_url: 'https://ivostudio.com.ng',
  founder_bio_highlight:
    'I design, build, and secure production portfolio systems and studio web applications from custom typography through Firestore security rules.',
  community_url: 'https://chat.whatsapp.com/foundry-by-ivo-cohort-1',
  featured_course_slug: '14-day-portfolio',
  ecosystem: {
    learn_status: 'Active 2027',
    community_status: 'Launching 2027',
    labs_status: 'Coming Later',
  },
  social_links: {
    instagram: 'https://instagram.com',
    x: 'https://x.com',
    linkedin: 'https://linkedin.com',
    youtube: 'https://youtube.com',
  },
};

export const INITIAL_COURSES: CourseDocument[] = [
  {
    id: '14-day-portfolio',
    slug: '14-day-portfolio',
    title: 'The 14-Day Portfolio Website',
    subtitle:
      'Build your architecture portfolio website in 14 days. With AI, without the generic AI look.',
    track: 'Students & Recent Graduates',
    sort_order: 1,
    has_detail_page: true,
    published: true,
    status: 'waitlist',
    delivery_mode: 'live_cohort',
    cohort_number: 1,
    next_cohort_number: 2,
    date_range: 'February 15 – 28, 2027',
    launch_window: 'February 2027',
    duration_label: '14 Days',
    format_label: '4 Live Sessions (Recorded)',
    seat_cap: '15–20',
    early_bird_limit: '5–7',
    next_release_note: 'Self-paced release: April 2027',
    problem: {
      heading:
        'Architecture school taught you to design. Almost nobody taught you to publish online.',
      paragraphs: [
        'A 40MB PDF portfolio rarely gets opened cleanly on mobile, cannot be searched, and says nothing about how you think on the open web. Drag-and-drop templates make every graduate look identical.',
        'At the same time, generating a website with AI using vague prompts leaves you with telltale purple gradients, bloated buzzwords, fragile layouts, and insecure databases.',
      ],
      core_shift_statement:
        'You already know how to curate spatial work. This cohort teaches you to direct AI with architectural restraint, wire real Firestore data and auth, and publish on your own domain.',
    },
    deliverables: [
      {
        title: 'Live Custom-Domain Portfolio',
        description:
          'A responsive architectural portfolio website published on your own domain with clean drawing hierarchy.',
        artifact_type: 'website',
      },
      {
        title: 'No-Code Firestore Project Manager',
        description:
          'A structured database backend so you can add, reorder, or edit studio projects without editing code.',
        artifact_type: 'database',
      },
      {
        title: 'Working Contact Form',
        description:
          'An inquiry and studio brief intake form stored safely in Firestore with input validation.',
        artifact_type: 'database',
      },
      {
        title: 'Protected Firebase Admin Login',
        description:
          'Google Auth + server-verified admin access so only you can edit projects or read client inquiries.',
        artifact_type: 'website',
      },
      {
        title: 'Security & Anti-Slop Audit',
        description:
          'A line-by-line review of your Firestore rules and visual polish pass to strip generic AI habits.',
        artifact_type: 'toolkit',
      },
      {
        title: 'Day-by-Day Prompt Library & Checklists',
        description:
          'Reusable custom instructions, architectural copy frameworks, and launch checklists.',
        artifact_type: 'toolkit',
      },
    ],
    curriculum: [
      {
        group_label: 'Week 1: AI Literacy, Prompting & The Visual Build',
        items: [
          {
            step_label: 'Day 1',
            title: 'Portfolio structure & project curation',
            summary:
              'Select 4 to 6 studio projects, define your architectural voice, and map page hierarchy.',
            deliverable_output: 'Site map + 4–6 curated project folders',
          },
          {
            step_label: 'Day 2',
            title: 'AI literacy for architects',
            summary:
              'Understand how LLMs generate UI code, where they fail design discipline, and how to direct them.',
            deliverable_output: 'Prompting critique notes',
          },
          {
            step_label: 'Day 3',
            title: 'Custom instructions & visual direction',
            summary:
              'Author anti-slop typography, spacing, and grid rules before writing a single component.',
            deliverable_output: 'Custom architectural design system prompt',
          },
          {
            step_label: 'Day 4',
            title: 'Workspace & toolchain setup',
            summary:
              'Connect Google AI Studio, GitHub, and Firebase into one reproducible build setup.',
            deliverable_output: 'Connected repository & Firebase project',
          },
          {
            step_label: 'Day 5',
            title: 'Homepage & editorial hero build',
            summary:
              'Build a restrained architectural monograph landing page that frames your work cleanly.',
            deliverable_output: 'Live homepage draft',
          },
          {
            step_label: 'Day 6',
            title: 'Project case-study layout',
            summary:
              'Pair floorplans, sections, renders, and spatial notes into scannable project pages.',
            deliverable_output: 'First full project case study page',
          },
          {
            step_label: 'Day 7',
            title: 'Responsive grid & Week 1 pin-up',
            summary:
              'Refine mobile legibility, drawing resolution, and layout rhythm in live review.',
            deliverable_output: 'Mobile-verified frontend build',
          },
        ],
      },
      {
        group_label: 'Week 2: Firestore, Auth, Security & Launch',
        items: [
          {
            step_label: 'Day 8',
            title: 'Firestore data model for projects',
            summary:
              'Move portfolio project entries out of static files into a structured Firestore collection.',
            deliverable_output: 'Live Firestore project feed',
          },
          {
            step_label: 'Day 9',
            title: 'Protected admin authentication',
            summary:
              'Configure Firebase Auth so only your verified account can modify studio records.',
            deliverable_output: 'Locked admin session flow',
          },
          {
            step_label: 'Day 10',
            title: 'Built-in project manager CMS',
            summary:
              'Build your private dashboard to publish project notes, metadata, and drawings without touching code.',
            deliverable_output: 'Working private project manager',
          },
          {
            step_label: 'Day 11',
            title: 'Contact form & inquiry storage',
            summary:
              'Capture studio inquiries directly in Firestore with clean client and server validation.',
            deliverable_output: 'Verified contact intake pipeline',
          },
          {
            step_label: 'Day 12',
            title: 'Security rules & vulnerability check',
            summary:
              'Write and test strict Firestore rules so private inquiries stay private and admin writes stay locked.',
            deliverable_output: 'Hardened & tested firestore.rules',
          },
          {
            step_label: 'Day 13',
            title: 'The AI slop audit & polish pass',
            summary:
              'Run the Foundry audit checklist to strip generic AI artifacts, fix contrast, and tighten copy.',
            deliverable_output: 'Signed-off audit checklist',
          },
          {
            step_label: 'Day 14',
            title: 'Custom domain launch & Cohort showcase',
            summary:
              'Deploy to your custom domain and present your finished portfolio to the cohort.',
            deliverable_output: 'Live custom-domain portfolio website',
          },
        ],
      },
    ],
    free_lesson: {
      is_published: true,
      slug: 'spot-and-fix-ai-slop',
      badge: 'FREE 10-MINUTE BREAKDOWN',
      title: 'How to Spot and Fix AI Slop in an Architecture Portfolio',
      subtitle:
        'See two real homepages side by side, learn the signs of generic AI work, and walk through the exact 6-point fix pass.',
      video_url: '',
      duration: '10 mins',
      key_takeaways: [
        {
          title: 'Replace floating pill clutter with unboxed typography',
          description:
            'Default AI layouts stack rounded-full status tags above headlines. Clean middle-dot metadata restores studio authority.',
        },
        {
          title: 'Keep architectural drawings free of gradient washes',
          description:
            'Let floorplans, sections, and photography carry tone against calm neutral dark or chalk surfaces.',
        },
        {
          title: 'Write site, climate, and tectonic specifics',
          description:
            'Replace generic AI phrases like "visionary spatial synergy" with clear program, material, and location facts.',
        },
      ],
      copy_paste_resource: {
        label: 'Anti-Slop Custom Instruction Prompt',
        content:
          'Design like an architectural monograph studio. Never place static rounded-full pills on dates, tags, or kickers; render metadata as unboxed monospace text with middle-dot (·) separators. Keep maximum two font families, enforce 45–65ch body line lengths, avoid unsolicited neon purple gradients, and keep drawings crisp without cluttered text overlays.',
      },
      checklist_download_url: '#download-checklist',
    },
    pricing: {
      is_announced: true,
      ngn_early_bird: '₦20,000',
      ngn_standard: '₦25,000',
      ngn_deposit: '₦15,000',
      ngn_balance: '₦10,000',
      usd_standard: '$29–$35',
      show_installments: true,
      waitlist_url: '',
      paystack_early_url: '',
      paystack_standard_url: '',
      paystack_deposit_url: '',
      gumroad_url: '',
    },
    prerequisites: [
      'A laptop with a modern browser and reliable internet connection.',
      '4 to 6 studio projects with clean floorplans, sections, diagrams, and renders ready in one folder.',
      'Free Google and GitHub accounts (set up before Day 4).',
      'Zero prior coding experience required.',
    ],
    hosting_cost_note:
      'Your only external cost is a custom domain name (optional during the 14 days). Firebase Spark free tier and static hosting cover student portfolio traffic at zero monthly cost.',
    refund_policy:
      'Full refund if requested at least 7 days before Live Session 1, or within 48 hours after Live Session 1 if the course is not right for you.',
    faqs: [
      {
        question: 'Do I need to know how to code?',
        answer: 'No. You learn how to direct AI clearly and inspect what it builds.',
      },
      {
        question: 'What if I miss a live session?',
        answer:
          'All four live sessions are recorded and uploaded to the cohort workspace shortly after each call.',
      },
      {
        question: 'Will my site look like every other AI website?',
        answer:
          'No. Day 3 custom design instructions and the Day 13 AI slop audit exist specifically to prevent generic templates.',
      },
      {
        question: 'Do I get a certificate?',
        answer:
          'Yes — a certificate of completion is issued when you ship your live site by Day 14 and submit at least 10 of the 14 daily deliverables.',
      },
    ],
    testimonials: [],
  },
];

export const INITIAL_COHORTS: Cohort[] = [
  {
    id: 'cohort-1',
    courseId: '14-day-portfolio',
    name: 'Cohort 1',
    status: 'waitlist',
    start: 'February 15, 2027',
    end: 'February 28, 2027',
    capacity: 20,
    seatsLeft: 20,
    sessionCount: 4,
    sessionDates: 'Feb 15, Feb 19, Feb 23 & Feb 28, 2027 (7:00 PM WAT)',
    earlyBird: {
      active: true,
      limit: 7,
      seatsLeft: 7,
      opens: 'January 25, 2027',
      closes: 'February 8, 2027',
    },
    tiers: [
      {
        id: 'early-bird',
        name: 'Early-bird',
        price: '₦20,000',
        description:
          'Discounted seat for waitlist members (first 5–7 seats) who commit to a short testimonial and Day 14 showcase.',
        closes: 'February 8, 2027',
        limit: 7,
        active: true,
      },
      {
        id: 'standard',
        name: 'Standard',
        price: '₦25,000',
        description:
          'Full 14-day cohort access, all four live sessions, recordings, private community, and Day 14 showcase.',
        closes: 'February 14, 2027',
        limit: 20,
        active: true,
      },
    ],
    depositPrice: '₦15,000',
    balancePrice: '₦10,000',
    featured: true,
    isPublic: true,
  },
];

export const INITIAL_COHORT_PRIVATE: CohortPrivate = {
  cohortId: 'cohort-1',
  communityGroupLink: 'https://chat.whatsapp.com/foundry-by-ivo-cohort-1',
  liveSessionLink: 'https://meet.google.com/foundry-ivo-cohort-1',
  preWorkChecklistNote:
    'Join the group, gather 4–6 project folders locally, and verify your Google + GitHub accounts before Day 1.',
};

export const INITIAL_COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'post-welcome-cohort-1',
    authorId: 'ivo-admin',
    authorName: 'Inioluwa Oladipupo (IVO)',
    authorRole: 'Founder & Instructor',
    category: 'announcement',
    title: 'Welcome to the Foundry Community',
    body: 'Share your portfolio drafts, Day 1 to Day 14 deliverables, and AI prompting roadblocks here. Remember our rules: be kind, say clearly when something is AI-generated, and give feedback that explains both what works and what could be better.',
    usesAi: false,
    visibility: 'public',
    replyCount: 0,
  },
  {
    id: 'post-day3-critique-sample',
    authorId: 'ivo-admin',
    authorName: 'Inioluwa Oladipupo (IVO)',
    authorRole: 'Founder & Instructor',
    category: 'critique',
    dayNumber: 3,
    title: 'Example Day 3 Critique: Stripping AI slop pills and restoring grid discipline',
    body: 'When reviewing student drafts, the fastest tell of unguided AI output is floating status pills above the headline and glossy gradient cards. Switching to unboxed monospace metadata with middle-dot separators immediately restores architectural authority.',
    projectUrl: 'https://ivostudio.com.ng',
    usesAi: true,
    aiDisclosure:
      'Layout structure drafted with custom instruction files; typography and spacing tuned manually.',
    visibility: 'public',
    replyCount: 0,
  },
];

export const CHECKLIST_ITEMS = [
  {
    id: 'pills',
    title: 'Strip decorative pill badges from static metadata',
    detail:
      'Replace rounded-full capsules on dates, categories, and tags with clean unboxed text separated by middle dots (·) or slashes.',
  },
  {
    id: 'gradients',
    title: 'Remove unsolicited neon or purple-blue gradients',
    detail:
      'Architectural portfolios should let drawings, models, and photography carry color on a calm neutral canvas.',
  },
  {
    id: 'copy',
    title: 'Cut generic AI buzzwords from project headlines',
    detail:
      'Replace "visionary", "elevating spaces", or "holistic synergy" with site, program, structure, climate, and material facts.',
  },
  {
    id: 'hierarchy',
    title: 'Fix typography scale and orphan headline words',
    detail:
      'Pair at most two font families, enforce readable 65ch body line lengths, and constrain headline width so single words never dangle.',
  },
  {
    id: 'drawings',
    title: 'Give drawings room instead of cropping them into tiny cards',
    detail:
      'Floorplans, sections, and axonometrics need breathing room and high-contrast legibility—never cram 3-line text overlays over drawings.',
  },
  {
    id: 'security',
    title: 'Audit auth, contact form storage, and database rules',
    detail:
      'Ensure inquiries and admin project edits are backed by verified authentication and strict server-enforced Firestore rules.',
  },
];
