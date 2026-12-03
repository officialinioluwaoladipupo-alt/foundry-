import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, LogOut, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useFoundry } from '../context/FoundryContext';
import { downloadCsv } from '../utils/csvExport';
import type {
  ArtifactType,
  Cohort,
  CourseDocument,
  CourseStatus,
  DeliveryMode,
  SiteSettings,
} from '../types/foundry';

function createBlankCourse(nextSortOrder: number): CourseDocument {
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
    pricing: {
      is_announced: false,
      ngn_early_bird: '₦20,000',
      ngn_standard: '₦25,000',
      ngn_deposit: '₦15,000',
      ngn_balance: '₦10,000',
      usd_standard: '$29–$35',
      show_installments: false,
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
    adminEnrollments,
    signInWithGoogle,
    signOutUser,
    seedFirestoreCatalog,
    updateSiteSettings,
    saveCourseDocument,
    deleteCourseDocument,
    submitEnrollment,
    updateCohort,
    updateCohortPrivate,
  } = useFoundry();

  const [adminSubTab, setAdminSubTab] = useState<'settings' | 'courses' | 'cohorts'>('courses');

  // Site Settings Draft
  const [draftSettings, setDraftSettings] = useState<SiteSettings>(siteSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');

  // Course Editor Draft
  const [selectedCourseId, setSelectedCourseId] = useState<string>(featuredCourse.id);
  const [draftCourse, setDraftCourse] = useState<CourseDocument>(featuredCourse);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingCourse, setDeletingCourse] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseNotice, setCourseNotice] = useState('');

  // Cohort Editor Draft
  const [draftCohort, setDraftCohort] = useState<Cohort>(featuredCohort);
  const [draftGroupLink, setDraftGroupLink] = useState(
    cohortPrivate?.communityGroupLink || 'https://chat.whatsapp.com/foundry-by-ivo-cohort-1'
  );
  const [savingCohort, setSavingCohort] = useState(false);
  const [cohortNotice, setCohortNotice] = useState('');
  const [syncingSeed, setSyncingSeed] = useState(false);
  const [syncingPaystack, setSyncingPaystack] = useState(false);
  const [paystackSyncNotice, setPaystackSyncNotice] = useState('');

  useEffect(() => {
    setDraftSettings(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    if (isCreatingNew) return;
    const matched = courses.find((c) => c.id === selectedCourseId);
    if (matched) {
      setDraftCourse(matched);
    } else if (courses.length > 0) {
      setSelectedCourseId(courses[0].id);
      setDraftCourse(courses[0]);
    }
  }, [courses, selectedCourseId, isCreatingNew]);

  useEffect(() => {
    setDraftCohort(featuredCohort);
  }, [featuredCohort]);

  useEffect(() => {
    if (cohortPrivate?.communityGroupLink) {
      setDraftGroupLink(cohortPrivate.communityGroupLink);
    }
  }, [cohortPrivate]);

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsNotice('');
    if (draftSettings.tagline.trim().length < 3 || draftSettings.current_year.trim().length < 4) {
      setSettingsNotice('Tagline (min 3 chars) and Year (min 4 chars) are required.');
      return;
    }
    setSavingSettings(true);
    try {
      await updateSiteSettings(draftSettings);
      setSettingsNotice('Site settings saved to Firestore. All global variables updated.');
    } catch (err) {
      setSettingsNotice(err instanceof Error ? err.message : 'Unable to save site settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourseNotice('');
    if (
      draftCourse.id.trim().length < 2 ||
      draftCourse.slug.trim().length < 2 ||
      draftCourse.title.trim().length < 3 ||
      draftCourse.subtitle.trim().length < 3 ||
      draftCourse.track.trim().length < 2
    ) {
      setCourseNotice(
        'Course ID, slug, title (3+ chars), subtitle (3+ chars), and track are required.'
      );
      return;
    }
    setSavingCourse(true);
    try {
      const savedId = await saveCourseDocument(draftCourse);
      setIsCreatingNew(false);
      setConfirmDeleteId(null);
      setSelectedCourseId(savedId);
      setCourseNotice(
        `Saved "${draftCourse.title}" (${draftCourse.status}) to Firestore. Changes are live.`
      );
    } catch (err) {
      setCourseNotice(err instanceof Error ? err.message : 'Unable to save course document.');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    if (courses.length <= 1) {
      setCourseNotice('At least one course must remain in the catalog.');
      setConfirmDeleteId(null);
      return;
    }
    setDeletingCourse(true);
    setCourseNotice('');
    try {
      await deleteCourseDocument(courseId);
      const remaining = courses.filter((c) => c.id !== courseId);
      if (remaining.length > 0) {
        setSelectedCourseId(remaining[0].id);
        setDraftCourse(remaining[0]);
      }
      setConfirmDeleteId(null);
      setCourseNotice(`Deleted course "${courseId}" from Firestore.`);
    } catch (err) {
      setCourseNotice(err instanceof Error ? err.message : 'Unable to delete course.');
    } finally {
      setDeletingCourse(false);
    }
  };

  const handleSaveCohortAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCohort(true);
    setCohortNotice('');
    try {
      await updateCohort(draftCohort);
      await updateCohortPrivate({
        cohortId: draftCohort.id,
        communityGroupLink: draftGroupLink,
        liveSessionLink: cohortPrivate?.liveSessionLink || '',
        preWorkChecklistNote: cohortPrivate?.preWorkChecklistNote || '',
      });
      setCohortNotice('Cohort schedule & private group link saved in Firestore.');
    } catch (err) {
      setCohortNotice(err instanceof Error ? err.message : 'Unable to save cohort changes.');
    } finally {
      setSavingCohort(false);
    }
  };

  const handleSeedSync = async () => {
    setSyncingSeed(true);
    setSettingsNotice('');
    setCourseNotice('');
    try {
      await seedFirestoreCatalog();
      setSettingsNotice('Unified site_settings and initial courses synced to Firestore.');
      setCourseNotice('Unified site_settings and initial courses synced to Firestore.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync seed data.';
      setSettingsNotice(msg);
      setCourseNotice(msg);
    } finally {
      setSyncingSeed(false);
    }
  };

  const handleSyncPaystack = async () => {
    if (!user) return;
    setSyncingPaystack(true);
    setPaystackSyncNotice('');
    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/paystack/transactions', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      const rawText = await response.text();
      let data: {
        configured?: boolean;
        message?: string;
        error?: string;
        transactions?: Array<{
          reference: string;
          email: string;
          customerName: string;
          phone: string;
          amountFormatted: string;
          paidAt: string;
          courseId?: string;
          cohortId?: string;
          tierName?: string;
        }>;
      } | null = null;

      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }

      if (!data) {
        setPaystackSyncNotice(
          'Paystack backend route (/api/paystack/transactions) was not found on this URL. Re-deploy/re-share the app or open the Dev Preview URL so the backend server is active.'
        );
        return;
      }

      if (!response.ok) {
        setPaystackSyncNotice(data.error || data.message || 'Unable to sync Paystack transactions.');
        return;
      }

      if (data.configured === false) {
        setPaystackSyncNotice(
          'Add PAYSTACK_SECRET_KEY in your host environment variables (Vercel -> Settings -> Environment Variables, or AI Studio -> Settings -> Secrets) and redeploy to enable Paystack sync.'
        );
        return;
      }

      const transactions = Array.isArray(data.transactions) ? data.transactions : [];
      if (transactions.length === 0) {
        setPaystackSyncNotice('No successful Paystack transactions found yet.');
        return;
      }

      let importedCount = 0;
      const cohortIncrements = new Map<string, number>();

      for (const tx of transactions) {
        const sanitizedExpectedId = `enr_paystack_${tx.reference}`
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 120);
        const alreadyRecorded = adminEnrollments.some(
          (e) => e.paymentReference === tx.reference || e.id === sanitizedExpectedId
        );
        if (alreadyRecorded) continue;

        const targetCohortId = tx.cohortId || featuredCohort.id;
        const targetCourse =
          courses.find((c) => c.id === tx.courseId) ||
          courses.find((c) => {
            const cCohort = cohorts.find((ch) => ch.id === targetCohortId);
            return cCohort ? c.id === cCohort.courseId : false;
          }) ||
          featuredCourse;

        const safeName =
          (tx.customerName || '').trim().length >= 2
            ? tx.customerName.trim()
            : 'Foundry Student';
        const safeEmail =
          (tx.email || '').trim().length >= 5 ? tx.email.trim() : 'buyer@paystack.co';
        const safePhone =
          (tx.phone || '').trim().length >= 6 ? tx.phone.trim() : 'Provided at Paystack';

        await submitEnrollment({
          enrollmentId: sanitizedExpectedId,
          cohortId: targetCohortId,
          courseId: targetCourse.id,
          tierId: 'paystack',
          tierName: tx.tierName || 'Paystack Confirmed',
          name: safeName,
          email: safeEmail,
          whatsapp: safePhone,
          level: 'Student',
          schoolOrStudio: 'Paystack Checkout',
          projectsReady: 'Pending',
          paymentPlan: 'full',
          paymentReference: tx.reference,
          amountPaid: tx.amountFormatted,
          acceptedTerms: true,
        });

        importedCount += 1;
        cohortIncrements.set(targetCohortId, (cohortIncrements.get(targetCohortId) || 0) + 1);
      }

      for (const [cohortId, addedCount] of cohortIncrements.entries()) {
        const targetCohort = cohorts.find((c) => c.id === cohortId);
        if (targetCohort && targetCohort.seatsLeft > 0) {
          const nextSeatsLeft = Math.max(0, targetCohort.seatsLeft - addedCount);
          await updateCohort({
            ...targetCohort,
            seatsLeft: nextSeatsLeft,
          });
          if (draftCohort.id === targetCohort.id) {
            setDraftCohort((prev) => ({ ...prev, seatsLeft: nextSeatsLeft }));
          }
        }
      }

      setPaystackSyncNotice(
        importedCount > 0
          ? `Synced ${importedCount} new paid seat${importedCount === 1 ? '' : 's'} from Paystack.`
          : `Checked ${transactions.length} Paystack payment${transactions.length === 1 ? '' : 's'} — all already recorded.`
      );
    } catch (err) {
      setPaystackSyncNotice(
        err instanceof Error ? err.message : 'Failed to sync Paystack payments.'
      );
    } finally {
      setSyncingPaystack(false);
    }
  };

  const handleExportEnrollmentsCsv = () => {
    downloadCsv(
      'foundry-enrollments.csv',
      [
        'ID',
        'Name',
        'Email',
        'WhatsApp',
        'Course ID',
        'Cohort ID',
        'Tier',
        'Payment Plan',
        'Payment Status',
        'Amount Paid',
        'Payment Reference',
        'School / Studio',
        'Level',
      ],
      adminEnrollments.map((item) => [
        item.id,
        item.name,
        item.email,
        item.whatsapp,
        item.courseId,
        item.cohortId,
        item.tierName,
        item.paymentPlan,
        item.paymentStatus,
        item.amountPaid || '',
        item.paymentReference || '',
        item.schoolOrStudio,
        item.level,
      ])
    );
  };

  const handleExportWaitlistCsv = () => {
    downloadCsv(
      'foundry-waitlist.csv',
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
      adminWaitlists.map((item) => [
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
              href="#/"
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
    <div className="min-h-screen bg-[#1A1B19] text-[#DFE2E2]">
      {/* Dedicated Isolated Admin Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#353734] bg-[#222320]/95 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-lg font-semibold text-white">Foundry</span>
            <span className="border border-[#D4FF3A] px-2 py-0.5 text-xs font-mono text-[#D4FF3A]">
              ADMIN CONSOLE
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="hidden sm:inline text-[#A2A6A0]">{user.email}</span>
            <a
              href="#/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] hover:text-[#D4FF3A] transition-colors"
            >
              <span>Public Site</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 text-[#A2A6A0] hover:text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-6 py-10 space-y-8">
        {/* Top Sub-Navigation & Seed Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#292B27] border border-[#353734] rounded-2xl p-5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#222320] border border-[#353734] rounded-xl">
            {(
              [
                { id: 'courses', label: `Courses CMS (${courses.length})` },
                { id: 'settings', label: 'Site Settings (site_settings/global)' },
                { id: 'cohorts', label: 'Cohorts & Registrations' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAdminSubTab(sub.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  adminSubTab === sub.id
                    ? 'bg-[#D4FF3A] text-[#222320] font-semibold'
                    : 'text-[#A2A6A0] hover:text-white'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleSeedSync()}
            disabled={syncingSeed}
            className="px-4 py-2 text-xs font-semibold rounded-full border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer whitespace-nowrap"
          >
            {syncingSeed
              ? 'Syncing...'
              : isFirestoreSeeded
                ? 'Reset / Sync Initial Seed to Firestore'
                : 'Publish Initial Schema to Firestore'}
          </button>
        </div>

        {/* SUB-TAB 1: SITE SETTINGS */}
        {adminSubTab === 'settings' && (
          <form
            onSubmit={handleSaveSiteSettings}
            className="bg-[#292B27] border border-[#353734] rounded-2xl p-6 md:p-8 space-y-6"
          >
            <div>
              <p className="text-xs font-mono text-[#D4FF3A] mb-1">site_settings/global</p>
              <h1 className="font-display text-2xl font-semibold text-white">
                Global Brand, Ecosystem &amp; Links
              </h1>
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
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, tagline: e.target.value })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, current_year: e.target.value })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      featured_course_slug: e.target.value,
                    })
                  }
                  className={inputClass}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.title} ({c.slug})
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
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, community_url: e.target.value })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      founder_portfolio_url: e.target.value,
                    })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      founder_bio_highlight: e.target.value,
                    })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        learn_status: e.target.value,
                      },
                    })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        community_status: e.target.value,
                      },
                    })
                  }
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
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      ecosystem: {
                        ...draftSettings.ecosystem,
                        labs_status: e.target.value,
                      },
                    })
                  }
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
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        social_links: {
                          ...draftSettings.social_links,
                          [net]: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
              ))}
            </div>

            {settingsNotice && (
              <p className="text-xs font-medium text-[#D4FF3A]">{settingsNotice}</p>
            )}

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
            className="bg-[#292B27] border border-[#353734] rounded-2xl p-6 md:p-8 space-y-8"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#353734]">
              <div className="flex-1 max-w-md">
                <label className="block text-xs font-mono text-[#D4FF3A] mb-1.5">
                  Select Course Document (courses/{'{id}'})
                </label>
                <select
                  value={isCreatingNew ? '__new__' : selectedCourseId}
                  onChange={(e) => {
                    if (e.target.value === '__new__') return;
                    const chosen = courses.find((c) => c.id === e.target.value);
                    setIsCreatingNew(false);
                    setConfirmDeleteId(null);
                    setSelectedCourseId(e.target.value);
                    if (chosen) setDraftCourse(chosen);
                    setCourseNotice('');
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

              <div className="flex flex-wrap items-center gap-2.5 self-start">
                {isCreatingNew ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingNew(false);
                      const fallback = courses[0];
                      if (fallback) {
                        setSelectedCourseId(fallback.id);
                        setDraftCourse(fallback);
                      }
                      setCourseNotice('Discarded unsaved course draft.');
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
                        setConfirmDeleteId(null);
                        setSelectedCourseId(created.id);
                        setDraftCourse(created);
                        setCourseNotice(
                          'Editing new course draft. Fill in details and click Save to add it to Firestore.'
                        );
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
              </div>
            </div>

            {/* 1. Identity & Status */}
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-white">
                1. Identity, Routing &amp; Dynamic Status
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Document ID {!isCreatingNew && '(locked after creation)'}
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={!isCreatingNew}
                    value={draftCourse.id}
                    onChange={(e) => setDraftCourse({ ...draftCourse, id: e.target.value })}
                    className={`${inputClass} ${!isCreatingNew ? 'opacity-70 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">URL Slug</label>
                  <input
                    type="text"
                    required
                    value={draftCourse.slug}
                    onChange={(e) => setDraftCourse({ ...draftCourse, slug: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={draftCourse.sort_order}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        sort_order: Number(e.target.value) || 1,
                      })
                    }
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
                    onChange={(e) => setDraftCourse({ ...draftCourse, title: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Track</label>
                  <input
                    type="text"
                    required
                    value={draftCourse.track}
                    onChange={(e) => setDraftCourse({ ...draftCourse, track: e.target.value })}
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
                  onChange={(e) => setDraftCourse({ ...draftCourse, subtitle: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">
                  Cover Image URL (optional — leave blank for default studio photo)
                </label>
                <input
                  type="text"
                  value={draftCourse.cover_image_url || ''}
                  onChange={(e) =>
                    setDraftCourse({ ...draftCourse, cover_image_url: e.target.value })
                  }
                  placeholder="https://..."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">CTA State (status)</label>
                  <select
                    value={draftCourse.status}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        status: e.target.value as CourseStatus,
                      })
                    }
                    className={inputClass}
                  >
                    <option value="waitlist">waitlist</option>
                    <option value="early_bird">early_bird</option>
                    <option value="standard">standard</option>
                    <option value="self_paced">self_paced</option>
                    <option value="closed">closed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Delivery Mode</label>
                  <select
                    value={draftCourse.delivery_mode}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        delivery_mode: e.target.value as DeliveryMode,
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        cohort_number: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    placeholder="null if self-paced"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Next Cohort Number</label>
                  <input
                    type="number"
                    value={draftCourse.next_cohort_number ?? ''}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        next_cohort_number:
                          e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, date_range: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Launch Window</label>
                  <input
                    type="text"
                    value={draftCourse.launch_window}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, launch_window: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Duration Label</label>
                  <input
                    type="text"
                    value={draftCourse.duration_label}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, duration_label: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Format Label</label>
                  <input
                    type="text"
                    value={draftCourse.format_label}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, format_label: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Seat Cap</label>
                  <input
                    type="text"
                    value={draftCourse.seat_cap}
                    onChange={(e) => setDraftCourse({ ...draftCourse, seat_cap: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Early-Bird Limit</label>
                  <input
                    type="text"
                    value={draftCourse.early_bird_limit}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, early_bird_limit: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Next Release Note</label>
                  <input
                    type="text"
                    value={draftCourse.next_release_note}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, next_release_note: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.published}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, published: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Published on public site</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.has_detail_page}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, has_detail_page: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Show View Syllabus detail page</span>
                </label>
              </div>
            </div>

            {/* 2. Pricing & Checkout Links */}
            <div className="space-y-4 pt-6 border-t border-[#353734]">
              <h2 className="font-display text-lg font-semibold text-white">
                2. Pricing &amp; External Payment Links
              </h2>
              <div className="flex flex-wrap gap-6 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.pricing.is_announced}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, is_announced: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Pricing is announced publicly</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.pricing.show_installments}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: {
                          ...draftCourse.pricing,
                          show_installments: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Show 2-part installment option</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">NGN Early-Bird</label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_early_bird}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, ngn_early_bird: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">NGN Standard</label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_standard}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, ngn_standard: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">NGN Deposit</label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_deposit}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, ngn_deposit: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">NGN Balance</label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_balance}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, ngn_balance: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">USD Standard</label>
                  <input
                    type="text"
                    value={draftCourse.pricing.usd_standard}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        pricing: { ...draftCourse.pricing, usd_standard: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    ['waitlist_url', 'Waitlist URL (leave blank for built-in modal)'],
                    ['paystack_early_url', 'Paystack Early-Bird URL'],
                    ['paystack_standard_url', 'Paystack Standard URL'],
                    ['paystack_deposit_url', 'Paystack Deposit URL'],
                    ['gumroad_url', 'Gumroad International USD URL'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs text-[#A2A6A0] mb-1">{label}</label>
                    <input
                      type="text"
                      value={draftCourse.pricing[key]}
                      onChange={(e) =>
                        setDraftCourse({
                          ...draftCourse,
                          pricing: { ...draftCourse.pricing, [key]: e.target.value },
                        })
                      }
                      placeholder="https://..."
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Problem Block */}
            <div className="space-y-4 pt-6 border-t border-[#353734]">
              <h2 className="font-display text-lg font-semibold text-white">3. The Problem Block</h2>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Problem Heading</label>
                <input
                  type="text"
                  value={draftCourse.problem.heading}
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      problem: { ...draftCourse.problem, heading: e.target.value },
                    })
                  }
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
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      problem: {
                        ...draftCourse.problem,
                        paragraphs: e.target.value.split('\n'),
                      },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Core Shift Statement</label>
                <input
                  type="text"
                  value={draftCourse.problem.core_shift_statement}
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      problem: {
                        ...draftCourse.problem,
                        core_shift_statement: e.target.value,
                      },
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            {/* 4. Deliverables */}
            <div className="space-y-4 pt-6 border-t border-[#353734]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  4. Course Deliverables ({draftCourse.deliverables.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setDraftCourse({
                      ...draftCourse,
                      deliverables: [
                        ...draftCourse.deliverables,
                        { title: 'New Deliverable', description: '', artifact_type: 'website' },
                      ],
                    })
                  }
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
                        const next = [...draftCourse.deliverables];
                        next[idx] = { ...deliv, description: e.target.value };
                        setDraftCourse({ ...draftCourse, deliverables: next });
                      }}
                      placeholder="Description"
                      className={`${inputClass} md:col-span-5`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCourse({
                          ...draftCourse,
                          deliverables: draftCourse.deliverables.filter((_, i) => i !== idx),
                        })
                      }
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
            <div className="space-y-4 pt-6 border-t border-[#353734]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-white">
                  5. Attached Free Lesson (/lessons/{draftCourse.free_lesson.slug})
                </h2>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.free_lesson.is_published}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: {
                          ...draftCourse.free_lesson,
                          is_published: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Published</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Lesson Slug</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.slug}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, slug: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Badge Kicker</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.badge}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, badge: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Duration</label>
                  <input
                    type="text"
                    value={draftCourse.free_lesson.duration}
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, duration: e.target.value },
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, title: e.target.value },
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, video_url: e.target.value },
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: { ...draftCourse.free_lesson, subtitle: e.target.value },
                      })
                    }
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
                    onChange={(e) =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: {
                          ...draftCourse.free_lesson,
                          checklist_download_url: e.target.value,
                        },
                      })
                    }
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
                    onClick={() =>
                      setDraftCourse({
                        ...draftCourse,
                        free_lesson: {
                          ...draftCourse.free_lesson,
                          key_takeaways: [
                            ...draftCourse.free_lesson.key_takeaways,
                            { title: '', description: '' },
                          ],
                        },
                      })
                    }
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
                      onClick={() =>
                        setDraftCourse({
                          ...draftCourse,
                          free_lesson: {
                            ...draftCourse.free_lesson,
                            key_takeaways: draftCourse.free_lesson.key_takeaways.filter(
                              (_, i) => i !== idx
                            ),
                          },
                        })
                      }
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
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      free_lesson: {
                        ...draftCourse.free_lesson,
                        copy_paste_resource: {
                          label: e.target.value,
                          content: draftCourse.free_lesson.copy_paste_resource?.content || '',
                        },
                      },
                    })
                  }
                  placeholder="Block label (e.g. Portfolio Hero Critique Prompt)"
                  className={inputClass}
                />
                <textarea
                  rows={3}
                  value={draftCourse.free_lesson.copy_paste_resource?.content || ''}
                  onChange={(e) =>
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
                    })
                  }
                  placeholder="Paste prompt or checklist text students can copy..."
                  className={inputClass}
                />
              </div>
            </div>

            {/* 6. Curriculum Groups */}
            <div className="space-y-4 pt-6 border-t border-[#353734]">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  6. Curriculum &amp; Build Schedule
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setDraftCourse({
                      ...draftCourse,
                      curriculum: [
                        ...draftCourse.curriculum,
                        {
                          group_label: `Module ${draftCourse.curriculum.length + 1}`,
                          items: [],
                        },
                      ],
                    })
                  }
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
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={grp.group_label}
                        onChange={(e) => {
                          const next = [...draftCourse.curriculum];
                          next[gIdx] = { ...grp, group_label: e.target.value };
                          setDraftCourse({ ...draftCourse, curriculum: next });
                        }}
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={() => {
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
                        onClick={() =>
                          setDraftCourse({
                            ...draftCourse,
                            curriculum: draftCourse.curriculum.filter((_, i) => i !== gIdx),
                          })
                        }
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
            <div className="space-y-4 pt-6 border-t border-[#353734]">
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
                  onChange={(e) =>
                    setDraftCourse({
                      ...draftCourse,
                      prerequisites: e.target.value.split('\n'),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Hosting Cost Note</label>
                  <textarea
                    rows={2}
                    value={draftCourse.hosting_cost_note}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, hosting_cost_note: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Refund Policy</label>
                  <textarea
                    rows={2}
                    value={draftCourse.refund_policy}
                    onChange={(e) =>
                      setDraftCourse({ ...draftCourse, refund_policy: e.target.value })
                    }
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
                    onClick={() =>
                      setDraftCourse({
                        ...draftCourse,
                        faqs: [...draftCourse.faqs, { question: '', answer: '' }],
                      })
                    }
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
                        const next = [...draftCourse.faqs];
                        next[idx] = { ...faq, answer: e.target.value };
                        setDraftCourse({ ...draftCourse, faqs: next });
                      }}
                      placeholder="Answer"
                      className={`${inputClass} md:col-span-6`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCourse({
                          ...draftCourse,
                          faqs: draftCourse.faqs.filter((_, i) => i !== idx),
                        })
                      }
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
                    onClick={() =>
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
                      })
                    }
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
                        const next = [...draftCourse.testimonials];
                        next[idx] = { ...t, live_project_url: e.target.value };
                        setDraftCourse({ ...draftCourse, testimonials: next });
                      }}
                      placeholder="https://live-site.com"
                      className={`${inputClass} md:col-span-5`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCourse({
                          ...draftCourse,
                          testimonials: draftCourse.testimonials.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove testimonial"
                      className="md:col-span-1 flex justify-center text-[#A2A6A0] hover:text-[#FF7B7B] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={t.quote}
                      onChange={(e) => {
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

            {courseNotice && <p className="text-xs font-medium text-[#D4FF3A]">{courseNotice}</p>}

            <button
              type="submit"
              disabled={savingCourse}
              className="px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
            >
              {savingCourse ? 'Saving Course...' : `Save "${draftCourse.title}" to Firestore`}
            </button>
          </form>
        )}

        {/* SUB-TAB 3: COHORTS & REGISTRATIONS */}
        {adminSubTab === 'cohorts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 bg-[#292B27] border border-[#353734] rounded-2xl p-6 md:p-8">
              <div className="pb-5 mb-6 border-b border-[#353734]">
                <p className="text-xs font-mono text-[#D4FF3A]">Cohort Operations</p>
                <h2 className="font-display text-2xl font-semibold text-white">
                  Edit {draftCohort.name} &amp; Private Links
                </h2>
              </div>

              <form onSubmit={handleSaveCohortAdmin} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Cohort capacity status
                    </label>
                    <select
                      value={draftCohort.status}
                      onChange={(e) =>
                        setDraftCohort({
                          ...draftCohort,
                          status: e.target.value as Cohort['status'],
                        })
                      }
                      className={inputClass}
                    >
                      <option value="open">Open (Accepting seats)</option>
                      <option value="waitlist">Waitlist</option>
                      <option value="full">Full</option>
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
                      onChange={(e) => setDraftCohort({ ...draftCohort, name: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Start date
                    </label>
                    <input
                      type="text"
                      value={draftCohort.start}
                      onChange={(e) => setDraftCohort({ ...draftCohort, start: e.target.value })}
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
                      onChange={(e) => setDraftCohort({ ...draftCohort, end: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Capacity
                    </label>
                    <input
                      type="number"
                      value={draftCohort.capacity}
                      onChange={(e) =>
                        setDraftCohort({
                          ...draftCohort,
                          capacity: Number(e.target.value) || 20,
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Seats left
                    </label>
                    <input
                      type="number"
                      value={draftCohort.seatsLeft}
                      onChange={(e) =>
                        setDraftCohort({
                          ...draftCohort,
                          seatsLeft: Number(e.target.value) || 0,
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                      Early-bird seats left
                    </label>
                    <input
                      type="number"
                      value={draftCohort.earlyBird.seatsLeft}
                      onChange={(e) =>
                        setDraftCohort({
                          ...draftCohort,
                          earlyBird: {
                            ...draftCohort.earlyBird,
                            seatsLeft: Number(e.target.value) || 0,
                          },
                        })
                      }
                      className={`${inputClass} tabular-nums`}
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
                    onChange={(e) =>
                      setDraftCohort({ ...draftCohort, sessionDates: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#DFE2E2] mb-1">
                    Private WhatsApp / Discord group invite link
                  </label>
                  <input
                    type="url"
                    value={draftGroupLink}
                    onChange={(e) => setDraftGroupLink(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {cohortNotice && (
                  <p className="text-xs font-medium text-[#D4FF3A]">{cohortNotice}</p>
                )}

                <button
                  type="submit"
                  disabled={savingCohort}
                  className="px-6 py-2.5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] cursor-pointer"
                >
                  {savingCohort ? 'Updating Firestore...' : 'Save Cohort Operations'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                      {adminEnrollments.length} enrolled
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      Confirmed Seats
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSyncPaystack()}
                      disabled={syncingPaystack}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full border border-[#D4FF3A] text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${syncingPaystack ? 'animate-spin' : ''}`}
                      />
                      <span>{syncingPaystack ? 'Syncing...' : 'Sync Paystack'}</span>
                    </button>
                    {adminEnrollments.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportEnrollmentsCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-[#353734] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
                      >
                        <Download className="w-3 h-3 text-[#D4FF3A]" />
                        <span>CSV</span>
                      </button>
                    )}
                  </div>
                </div>

                {paystackSyncNotice && (
                  <p className="mb-3 rounded-xl border border-[#353734] bg-[#222320] px-3 py-2 text-xs text-[#D4FF3A]">
                    {paystackSyncNotice}
                  </p>
                )}

                {adminEnrollments.length === 0 ? (
                  <p className="text-xs text-[#A2A6A0]">No enrollments recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#353734] max-h-60 overflow-y-auto">
                    {adminEnrollments.map((item) => (
                      <div key={item.id} className="py-2.5 text-xs">
                        <p className="font-medium text-white">
                          {item.name} · {item.tierName}
                          {item.amountPaid ? ` (${item.amountPaid})` : ''}
                        </p>
                        <p className="text-[#A2A6A0]">
                          {item.email} · {item.whatsapp} · {item.paymentStatus}
                        </p>
                        {item.paymentReference && (
                          <p className="text-[11px] font-mono text-[#7A7E78] mt-0.5">
                            Ref: {item.paymentReference}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div>
                    <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                      {adminWaitlists.length} on waitlist
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      Waitlist Signups
                    </h3>
                  </div>

                  {adminWaitlists.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportWaitlistCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-[#353734] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[#D4FF3A]" />
                      <span>CSV</span>
                    </button>
                  )}
                </div>
                {adminWaitlists.length === 0 ? (
                  <p className="text-xs text-[#A2A6A0]">No waitlist entries yet.</p>
                ) : (
                  <div className="divide-y divide-[#353734] max-h-60 overflow-y-auto">
                    {adminWaitlists.map((item) => (
                      <div key={item.id} className="py-2.5 text-xs">
                        <p className="font-medium text-white">
                          {item.name} · {item.level}
                        </p>
                        <p className="text-[#A2A6A0]">
                          {item.email} · {item.schoolOrStudio}
                        </p>
                        <p className="text-[#A2A6A0] mt-0.5 line-clamp-2">
                          {item.biggestStruggle}
                        </p>
                      </div>
                    ))}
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
