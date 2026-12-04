import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useFoundry } from '../context/FoundryContext';
import { db } from '../lib/firebase';
import {
  buildDefaultCohortForCourse,
  buildNextCohortForCourse,
  buildRandomCode,
  computeBalanceSplit,
  createBlankCourse,
  formatAdminError,
  formatNairaFromKobo,
  getTimestampMillis,
  parseMaxNumberFromRange,
  parseNairaToKobo,
  slugifyTitle,
} from '../utils/adminHelpers';
import { downloadCsv } from '../utils/csvExport';
import { safeExternalHref } from '../utils/url';
import {
  resolveCourseCohort,
  type AccessCodeTierType,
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
    adminDataReady,
    isFirestoreSeeded,
    siteSettings,
    courses,
    cohorts,
    featuredCourse,
    featuredCohort,
    cohortPrivate,
    adminWaitlists,
    adminEnrollments,
    adminAccessCodes,
    signInWithGoogle,
    signOutUser,
    seedFirestoreCatalog,
    updateSiteSettings,
    saveCourseDocument,
    deleteCourseDocument,
    saveAccessCode,
    deleteAccessCode,
    deleteEnrollment,
    deleteWaitlistEntry,
    submitEnrollment,
    settleInstallmentEnrollment,
    updateCohort,
    deleteCohort,
    updateCohortPrivate,
    deleteCohortPrivate,
  } = useFoundry();

  const [adminSubTab, setAdminSubTab] = useState<'courses' | 'codes' | 'cohorts' | 'settings'>(
    'courses'
  );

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
  const [draftPaidGroupLink, setDraftPaidGroupLink] = useState('');
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingCourse, setDeletingCourse] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseNotice, setCourseNotice] = useState<AdminNotice | null>(null);

  // Access Code Manager Draft
  const [codeCourseId, setCodeCourseId] = useState<string>(featuredCourse.id);
  const [codeCohortId, setCodeCohortId] = useState<string>(featuredCohort.id);
  const [codeTierType, setCodeTierType] = useState<AccessCodeTierType>('early_bird_full');
  const [codeText, setCodeText] = useState<string>(() => buildRandomCode('early_bird_full'));
  const [codeAmountNgn, setCodeAmountNgn] = useState<string>(
    featuredCourse.pricing.ngn_early_bird || '₦20,000'
  );
  const [codeMaxUses, setCodeMaxUses] = useState<number>(() =>
    parseMaxNumberFromRange(featuredCourse.early_bird_limit, 7)
  );
  const [codeFallbackUrl, setCodeFallbackUrl] = useState<string>('');
  const [codeFormDirty, setCodeFormDirty] = useState(false);
  const [isEditingExistingCode, setIsEditingExistingCode] = useState(false);
  const [savingCode, setSavingCode] = useState(false);
  const [codeNotice, setCodeNotice] = useState<AdminNotice | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [confirmDeleteCodeId, setConfirmDeleteCodeId] = useState<string | null>(null);

  // Cohort Editor Draft
  const [selectedCohortId, setSelectedCohortId] = useState<string>(featuredCohort.id);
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
  const [syncingPaystack, setSyncingPaystack] = useState(false);
  const [paystackSyncNotice, setPaystackSyncNotice] = useState<AdminNotice | null>(null);
  const [verifiedPaystackRefs, setVerifiedPaystackRefs] = useState<string[] | null>(null);
  const [settlingEnrollmentId, setSettlingEnrollmentId] = useState<string | null>(null);
  const [confirmDeleteEnrollmentId, setConfirmDeleteEnrollmentId] = useState<string | null>(null);
  const [deletingEnrollmentId, setDeletingEnrollmentId] = useState<string | null>(null);
  const [confirmDeleteWaitlistId, setConfirmDeleteWaitlistId] = useState<string | null>(null);
  const [deletingWaitlistId, setDeletingWaitlistId] = useState<string | null>(null);
  const [enrollmentFilter, setEnrollmentFilter] = useState<'all' | 'deposit_paid' | 'confirmed'>(
    'all'
  );
  const [courseFilterId, setCourseFilterId] = useState<string>('all');
  const [enrollmentSearch, setEnrollmentSearch] = useState('');
  const [waitlistSearch, setWaitlistSearch] = useState('');

  const autoSyncedRef = useRef(false);
  const syncInFlightRef = useRef(false);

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

  // --- AUTO-CALCULATED ANALYTICS & DERIVED FIELDS ---

  const verifiedPaystackRefSet = useMemo(
    () => (verifiedPaystackRefs ? new Set(verifiedPaystackRefs) : null),
    [verifiedPaystackRefs]
  );

  // Unique seat-holding enrollments (exclude 2nd installment balance transactions from seat count)
  const seatHoldingEnrollments = useMemo(
    () => adminEnrollments.filter((e) => e.installmentStage !== 'balance'),
    [adminEnrollments]
  );

  // Automatic Revenue & Outstanding Balance totals across all enrollments
  const financialTotals = useMemo(() => {
    let collectedKobo = 0;
    let outstandingKobo = 0;
    let fullPaidCount = 0;
    let depositPaidCount = 0;

    for (const enr of adminEnrollments) {
      if (enr.amountPaid) {
        collectedKobo += parseNairaToKobo(enr.amountPaid);
      }
      if (enr.installmentStage !== 'balance') {
        if (enr.paymentStatus === 'deposit_paid') {
          depositPaidCount += 1;
          if (enr.balanceRemaining) {
            outstandingKobo += parseNairaToKobo(enr.balanceRemaining);
          }
        } else {
          fullPaidCount += 1;
        }
      }
    }

    return {
      collectedLabel: formatNairaFromKobo(collectedKobo),
      outstandingLabel: formatNairaFromKobo(outstandingKobo),
      collectedKobo,
      outstandingKobo,
      fullPaidCount,
      depositPaidCount,
    };
  }, [adminEnrollments]);

  // Auto-calculated seat counts for the currently selected Cohort
  const draftCohortMetrics = useMemo(() => {
    const enrolledSeats = seatHoldingEnrollments.filter(
      (e) => e.cohortId === draftCohort.id
    ).length;
    const earlyBirdUsed = seatHoldingEnrollments.filter(
      (e) =>
        e.cohortId === draftCohort.id &&
        (e.tierType === 'early_bird_full' || e.tierType === 'early_bird_installment')
    ).length;
    const seatsLeft = Math.max(0, (Number(draftCohort.capacity) || 0) - enrolledSeats);
    const ebLimit = Math.max(0, Number(draftCohort.earlyBird?.limit) || 0);
    const earlyBirdSeatsLeft = Math.max(0, ebLimit - earlyBirdUsed);
    const linkedCourse = courses.find((c) => c.id === draftCohort.courseId) || featuredCourse;
    return {
      enrolledSeats,
      seatsLeft,
      earlyBirdUsed,
      earlyBirdSeatsLeft,
      linkedCourse,
    };
  }, [seatHoldingEnrollments, draftCohort, courses, featuredCourse]);

  // Auto-calculated Pricing Splits for Courses CMS
  const coursePricingSplits = useMemo(() => {
    const standardSplit = computeBalanceSplit(
      draftCourse.pricing.ngn_standard,
      draftCourse.pricing.ngn_deposit
    );
    const earlyBirdSplit = computeBalanceSplit(
      draftCourse.pricing.ngn_early_bird,
      draftCourse.pricing.ngn_deposit
    );
    return {
      standardSplit,
      earlyBirdSplit,
    };
  }, [
    draftCourse.pricing.ngn_standard,
    draftCourse.pricing.ngn_early_bird,
    draftCourse.pricing.ngn_deposit,
  ]);

  // Auto-calculated Access Code Balance & Target Course
  const codeSelectedCourse = useMemo(
    () => courses.find((c) => c.id === codeCourseId) || featuredCourse,
    [courses, codeCourseId, featuredCourse]
  );

  const codeCourseCohorts = useMemo(
    () => cohorts.filter((c) => c.courseId === codeSelectedCourse.id),
    [cohorts, codeSelectedCourse.id]
  );

  const codeLinkedCohort = useMemo(
    () =>
      codeCourseCohorts.find((c) => c.id === codeCohortId) ||
      resolveCourseCohort(codeSelectedCourse, cohorts) ||
      featuredCohort,
    [codeCourseCohorts, codeCohortId, codeSelectedCourse, cohorts, featuredCohort]
  );

  useEffect(() => {
    if (codeLinkedCohort && codeLinkedCohort.id !== codeCohortId) {
      setCodeCohortId(codeLinkedCohort.id);
    }
  }, [codeLinkedCohort, codeCohortId]);

  // Keep Access Code Manager defaults synced with live Firestore course pricing unless admin edited manually
  useEffect(() => {
    if (codeFormDirty) return;
    const ebLimit = parseMaxNumberFromRange(codeSelectedCourse.early_bird_limit, 7);
    if (codeTierType === 'early_bird_full') {
      setCodeAmountNgn(codeSelectedCourse.pricing.ngn_early_bird || '₦20,000');
      setCodeFallbackUrl(codeSelectedCourse.pricing.paystack_early_url || '');
      setCodeMaxUses(ebLimit);
    } else if (codeTierType === 'early_bird_installment') {
      setCodeAmountNgn(codeSelectedCourse.pricing.ngn_deposit || '₦15,000');
      setCodeFallbackUrl(codeSelectedCourse.pricing.paystack_deposit_url || '');
      setCodeMaxUses(ebLimit);
    } else {
      setCodeAmountNgn(codeSelectedCourse.pricing.ngn_deposit || '₦15,000');
      setCodeFallbackUrl(codeSelectedCourse.pricing.paystack_deposit_url || '');
      setCodeMaxUses(0);
    }
  }, [codeSelectedCourse, codeTierType, codeFormDirty]);

  const codeAutoCalc = useMemo(() => {
    const depositKobo = parseNairaToKobo(codeAmountNgn);
    if (codeTierType === 'early_bird_full') {
      return {
        tierTotalLabel: codeSelectedCourse.pricing.ngn_early_bird || '₦20,000',
        tierTotalKobo: parseNairaToKobo(codeSelectedCourse.pricing.ngn_early_bird || '₦20,000'),
        depositKobo,
        balanceKobo: 0,
        balanceLabel: '',
        isInstallment: false,
      };
    }
    const tierTotalLabel =
      codeTierType === 'early_bird_installment'
        ? codeSelectedCourse.pricing.ngn_early_bird || '₦20,000'
        : codeSelectedCourse.pricing.ngn_standard || '₦25,000';
    const tierTotalKobo = parseNairaToKobo(tierTotalLabel);
    const balanceKobo = Math.max(0, tierTotalKobo - depositKobo);
    return {
      tierTotalLabel,
      tierTotalKobo,
      depositKobo,
      balanceKobo,
      balanceLabel: formatNairaFromKobo(balanceKobo),
      isInstallment: true,
    };
  }, [codeSelectedCourse, codeTierType, codeAmountNgn]);

  // Live code redemption counts calculated from actual enrollments
  const liveCodeUseMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const enr of seatHoldingEnrollments) {
      if (enr.accessCodeUsed) {
        const key = enr.accessCodeUsed.trim().toUpperCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return counts;
  }, [seatHoldingEnrollments]);

  const totalCodeRedemptions = useMemo(() => {
    let total = 0;
    for (const codeDoc of adminAccessCodes) {
      const liveUses = liveCodeUseMap.get(codeDoc.code.toUpperCase()) || 0;
      total += Math.max(codeDoc.usedCount || 0, liveUses);
    }
    return total;
  }, [adminAccessCodes, liveCodeUseMap]);

  // Sorted & Filtered Enrollments and Waitlists (newest first)
  const filteredEnrollments = useMemo(() => {
    const q = enrollmentSearch.trim().toLowerCase();
    return [...adminEnrollments]
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt))
      .filter((item) => {
        if (courseFilterId !== 'all' && item.courseId !== courseFilterId) {
          return false;
        }
        if (enrollmentFilter === 'deposit_paid' && item.paymentStatus !== 'deposit_paid') {
          return false;
        }
        if (enrollmentFilter === 'confirmed' && item.paymentStatus !== 'confirmed') {
          return false;
        }
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          (item.paymentReference || '').toLowerCase().includes(q) ||
          (item.accessCodeUsed || '').toLowerCase().includes(q)
        );
      });
  }, [adminEnrollments, courseFilterId, enrollmentFilter, enrollmentSearch]);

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

  const filteredEnrollmentTotals = useMemo(() => {
    let kobo = 0;
    let seats = 0;
    for (const item of filteredEnrollments) {
      if (item.amountPaid) kobo += parseNairaToKobo(item.amountPaid);
      if (item.installmentStage !== 'balance') seats += 1;
    }
    return {
      seats,
      collectedLabel: formatNairaFromKobo(kobo),
    };
  }, [filteredEnrollments]);

  // Helper to update course pricing with auto-calculated balance
  const updateCoursePricing = (patch: Partial<CourseDocument['pricing']>) => {
    setCourseDirty(true);
    setDraftCourse((prev) => {
      const nextPricing = { ...prev.pricing, ...patch };
      if ('ngn_standard' in patch || 'ngn_deposit' in patch) {
        const split = computeBalanceSplit(nextPricing.ngn_standard, nextPricing.ngn_deposit);
        nextPricing.ngn_balance = split.balanceLabel;
      }
      return { ...prev, pricing: nextPricing };
    });
  };

  const handleSelectCodeCourseOrTier = (nextCourseId: string, nextTier: AccessCodeTierType) => {
    const targetCourse = courses.find((c) => c.id === nextCourseId) || featuredCourse;
    const defaultCohort = resolveCourseCohort(targetCourse, cohorts) || featuredCohort;
    setCodeCourseId(targetCourse.id);
    setCodeCohortId(defaultCohort.id);
    setCodeTierType(nextTier);
    setCodeText(buildRandomCode(nextTier));
    setCodeFormDirty(false);
    setIsEditingExistingCode(false);
    setCodeNotice(null);

    const ebLimit = parseMaxNumberFromRange(targetCourse.early_bird_limit, 7);
    if (nextTier === 'early_bird_full') {
      setCodeAmountNgn(targetCourse.pricing.ngn_early_bird || '₦20,000');
      setCodeFallbackUrl(targetCourse.pricing.paystack_early_url || '');
      setCodeMaxUses(ebLimit);
    } else if (nextTier === 'early_bird_installment') {
      setCodeAmountNgn(targetCourse.pricing.ngn_deposit || '₦15,000');
      setCodeFallbackUrl(targetCourse.pricing.paystack_deposit_url || '');
      setCodeMaxUses(ebLimit);
    } else {
      setCodeAmountNgn(targetCourse.pricing.ngn_deposit || '₦15,000');
      setCodeFallbackUrl(targetCourse.pricing.paystack_deposit_url || '');
      setCodeMaxUses(0);
    }
  };

  const handleResetCodeForm = () => {
    setIsEditingExistingCode(false);
    setCodeFormDirty(false);
    setCodeText(buildRandomCode(codeTierType));
    setCodeNotice(null);
  };

  const sealPaidCourseGroupLink = async (
    rawUrl: string
  ): Promise<{ ok: boolean; sealed?: string; notice?: string }> => {
    const cleanUrl = rawUrl.trim();
    if (!cleanUrl) return { ok: true };
    if (!safeExternalHref(cleanUrl)) {
      return { ok: false, notice: 'Paid course group link must start with https:// or http://.' };
    }
    if (!user) return { ok: false, notice: 'Sign in required to seal group link.' };

    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/paystack/seal-group', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ groupUrl: cleanUrl }),
      });
      const rawText = await res.text();
      let data: { configured?: boolean; sealedGroupLink?: string; error?: string } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
      if (!data) {
        return {
          ok: false,
          notice:
            'Unable to reach /api/paystack/seal-group on this host. Ensure the API server is active.',
        };
      }
      if (!res.ok) {
        return { ok: false, notice: data.error || 'Unable to seal paid course group link.' };
      }
      if (data.configured === false || !data.sealedGroupLink) {
        return {
          ok: false,
          notice:
            'PAYSTACK_SECRET_KEY must be configured in server environment variables before sealing the course group link.',
        };
      }
      return { ok: true, sealed: data.sealedGroupLink };
    } catch {
      return { ok: false, notice: 'Network error while sealing paid course group link.' };
    }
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

    const standardSplit = computeBalanceSplit(
      draftCourse.pricing.ngn_standard,
      draftCourse.pricing.ngn_deposit
    );
    if (
      draftCourse.pricing.show_installments &&
      standardSplit.totalKobo > 0 &&
      standardSplit.depositKobo >= standardSplit.totalKobo
    ) {
      setCourseNotice({
        kind: 'error',
        text: 'NGN Deposit must be strictly less than NGN Standard when installments are enabled.',
      });
      return;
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

      let nextCourse: CourseDocument = {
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
          ngn_balance: standardSplit.balanceLabel,
        },
      };

      let sealMessage = '';
      const cleanPaidLink = draftPaidGroupLink.trim();
      if (cleanPaidLink) {
        const sealResult = await sealPaidCourseGroupLink(cleanPaidLink);
        if (!sealResult.ok) {
          setCourseNotice({
            kind: 'error',
            text: sealResult.notice || 'Unable to seal paid course group link.',
          });
          setSavingCourse(false);
          return;
        }
        if (sealResult.sealed) {
          nextCourse = { ...nextCourse, sealed_group_link: sealResult.sealed };
          sealMessage = ' Paid course WhatsApp link encrypted & synced to cohort.';
        }
      }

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
      let linkedCohortId = '';
      if (existingCohort) {
        const nextCapacity = Math.min(
          500,
          Math.max(1, parseMaxNumberFromRange(nextCourse.seat_cap, existingCohort.capacity))
        );
        const enrolledCount = seatHoldingEnrollments.filter(
          (enr) => enr.cohortId === existingCohort.id
        ).length;
        const nextSeatsLeft = Math.max(0, nextCapacity - enrolledCount);
        const ebLimit = Math.min(
          nextCapacity,
          Math.max(0, parseMaxNumberFromRange(nextCourse.early_bird_limit, existingCohort.earlyBird.limit))
        );
        const ebUsed = seatHoldingEnrollments.filter(
          (enr) =>
            enr.cohortId === existingCohort.id &&
            (enr.tierType === 'early_bird_full' || enr.tierType === 'early_bird_installment')
        ).length;
        const nextCohortStatus: Cohort['status'] =
          nextCourse.status === 'self_paced'
            ? 'self-paced'
            : nextCourse.status === 'closed' || (nextSeatsLeft === 0 && (nextCourse.status === 'early_bird' || nextCourse.status === 'standard'))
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
          capacity: nextCapacity,
          seatsLeft: nextSeatsLeft,
          depositPrice: nextCourse.pricing.ngn_deposit,
          balancePrice: standardSplit.balanceLabel,
          earlyBird: {
            ...existingCohort.earlyBird,
            active: ebLimit > 0,
            limit: ebLimit,
            seatsLeft: Math.max(0, ebLimit - ebUsed),
          },
          tiers: existingCohort.tiers.map((tier) => {
            if (tier.id === 'early-bird') {
              return { ...tier, price: nextCourse.pricing.ngn_early_bird, limit: ebLimit };
            }
            if (tier.id === 'standard') {
              return {
                ...tier,
                price: nextCourse.pricing.ngn_standard,
                limit: nextCapacity,
              };
            }
            return tier;
          }),
        };

        await updateCohort(syncedCohort);
        linkedCohortId = syncedCohort.id;
        if (draftCohort.id === syncedCohort.id && !cohortDirty) {
          setDraftCohort(syncedCohort);
        }
      } else {
        const autoCohort = buildDefaultCohortForCourse({ ...nextCourse, id: savedId });
        await updateCohort(autoCohort);
        linkedCohortId = autoCohort.id;
      }

      if (cleanPaidLink && linkedCohortId) {
        let existingLive = '';
        let existingPreWork = '';
        try {
          const privSnap = await getDoc(doc(db, 'cohortPrivate', linkedCohortId));
          if (privSnap.exists()) {
            const pData = privSnap.data() as {
              liveSessionLink?: string;
              preWorkChecklistNote?: string;
            };
            existingLive = pData.liveSessionLink || '';
            existingPreWork = pData.preWorkChecklistNote || '';
          }
        } catch {
          // Preserve defaults if private doc does not exist yet
        }
        await updateCohortPrivate({
          cohortId: linkedCohortId,
          communityGroupLink: cleanPaidLink,
          liveSessionLink: existingLive,
          preWorkChecklistNote: existingPreWork,
        });
        if (selectedCohortId === linkedCohortId) {
          setDraftGroupLink(cleanPaidLink);
        }
      }

      setDraftCourse({ ...nextCourse, id: savedId });
      setDraftPaidGroupLink('');
      setIsCreatingNew(false);
      setCourseDirty(false);
      setPendingCourseSwitchId(null);
      setCustomIdTouched(false);
      setCustomSlugTouched(false);
      setConfirmDeleteId(null);
      setSelectedCourseId(savedId);
      setCourseNotice({
        kind: 'success',
        text: `Saved "${nextCourse.title}" (${nextCourse.status}) & synced cohort status, capacity, and pricing.${sealMessage}`,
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

  const handleCreateAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeNotice(null);
    const normalizedCode = codeText.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (normalizedCode.length < 4) {
      setCodeNotice({
        kind: 'error',
        text: 'Code must be at least 4 uppercase letters or numbers.',
      });
      return;
    }
    const existingCode = adminAccessCodes.find((c) => c.code === normalizedCode);
    if (existingCode && existingCode.courseId !== codeSelectedCourse.id) {
      const boundCourse = courses.find((c) => c.id === existingCode.courseId);
      setCodeNotice({
        kind: 'error',
        text: `Code "${normalizedCode}" already belongs to "${boundCourse?.title || existingCode.courseId}". Use a new code string for "${codeSelectedCourse.title}".`,
      });
      return;
    }

    const amountKobo = codeAutoCalc.depositKobo;
    if (amountKobo < 10000) {
      setCodeNotice({
        kind: 'error',
        text: 'Enter a valid NGN amount (at least ₦100).',
      });
      return;
    }
    if (codeFallbackUrl.trim() && !safeExternalHref(codeFallbackUrl)) {
      setCodeNotice({
        kind: 'error',
        text: 'Static Paystack Fallback URL must start with https:// or http://.',
      });
      return;
    }
    if (codeAutoCalc.isInstallment) {
      if (codeAutoCalc.tierTotalKobo < 10000) {
        setCodeNotice({
          kind: 'error',
          text: `Set a valid course tier price on "${codeSelectedCourse.title}" before creating an installment code.`,
        });
        return;
      }
      if (codeAutoCalc.balanceKobo <= 0) {
        setCodeNotice({
          kind: 'error',
          text: `Installment deposit (${formatNairaFromKobo(amountKobo)}) must be less than the course tier price (${codeAutoCalc.tierTotalLabel}).`,
        });
        return;
      }
    }

    setSavingCode(true);
    try {
      const preservedUsedCount = existingCode
        ? Math.max(existingCode.usedCount || 0, liveCodeUseMap.get(normalizedCode) || 0)
        : liveCodeUseMap.get(normalizedCode) || 0;
      const safeMaxUses = Math.max(0, Math.round(Number(codeMaxUses) || 0));
      const isCappedOut = safeMaxUses > 0 && preservedUsedCount >= safeMaxUses;

      const isWaitlisted =
        codeTierType === 'early_bird_full' || codeTierType === 'early_bird_installment';
      const paymentPlan = codeTierType === 'early_bird_full' ? 'full' : 'installment';

      await saveAccessCode(
        {
          id: normalizedCode,
          code: normalizedCode,
          courseId: codeSelectedCourse.id,
          cohortId: codeLinkedCohort.id,
          tierType: codeTierType,
          isWaitlisted,
          paymentPlan,
          amountLabel: formatNairaFromKobo(amountKobo),
          balanceLabel: paymentPlan === 'installment' ? codeAutoCalc.balanceLabel : '',
          balanceKobo: paymentPlan === 'installment' ? codeAutoCalc.balanceKobo : 0,
          amountKobo,
          maxUses: safeMaxUses,
          usedCount: preservedUsedCount,
          active: !isCappedOut,
          paystackFallbackUrl: codeFallbackUrl.trim(),
        },
        !existingCode
      );
      setCodeNotice({
        kind: 'success',
        text: existingCode
          ? `Updated ${normalizedCode} (${preservedUsedCount} existing uses preserved).`
          : paymentPlan === 'installment'
            ? `Saved installment code ${normalizedCode} (${formatNairaFromKobo(amountKobo)} deposit + ${codeAutoCalc.balanceLabel} balance).`
            : `Saved early-bird code ${normalizedCode} (${formatNairaFromKobo(amountKobo)} full payment).`,
      });
      setIsEditingExistingCode(false);
      setCodeFormDirty(false);
      setCodeText(buildRandomCode(codeTierType));
    } catch (err) {
      setCodeNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to save access code.'),
      });
    } finally {
      setSavingCode(false);
    }
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCodeId(key);
      window.setTimeout(() => {
        setCopiedCodeId((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      setCodeNotice({
        kind: 'error',
        text: 'Clipboard access blocked. Copy the code manually from the list.',
      });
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
    const existingEnrollments = seatHoldingEnrollments.filter((e) => e.courseId === courseId);
    if (existingEnrollments.length > 0) {
      setCourseNotice({
        kind: 'error',
        text: `Cannot delete "${courseId}" while ${existingEnrollments.length} enrolled seat(s) exist. Uncheck "Published on public site" and set Status to "closed" to archive it safely.`,
      });
      setConfirmDeleteId(null);
      return;
    }

    const deletedCourse = courses.find((c) => c.id === courseId);
    setDeletingCourse(true);
    setCourseNotice(null);
    try {
      const linkedCohorts = cohorts.filter((c) => c.courseId === courseId);
      const linkedCodes = adminAccessCodes.filter((c) => c.courseId === courseId);

      for (const ch of linkedCohorts) {
        await deleteCohortPrivate(ch.id);
        await deleteCohort(ch.id);
      }
      for (const codeDoc of linkedCodes) {
        await deleteAccessCode(codeDoc.id);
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
        text: `Deleted course "${courseId}" and cleaned up ${linkedCohorts.length} cohort(s) & ${linkedCodes.length} code(s).`,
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
      setConfirmDeleteCohortId(null);
      setCohortNotice({
        kind: 'success',
        text: `Created ${nextCohort.name} for "${targetCourse.title}" (${nextCohort.capacity} capacity).`,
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
    const enrolledInCohort = seatHoldingEnrollments.filter((e) => e.cohortId === cohortId).length;
    if (enrolledInCohort > 0) {
      setCohortNotice({
        kind: 'error',
        text: `Cannot delete cohort with ${enrolledInCohort} enrolled student(s).`,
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
      setCohortDirty(false);
      setCohortNotice({
        kind: 'success',
        text: `Deleted empty cohort "${cohortId}".`,
      });
    } catch (err) {
      setCohortNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to delete empty cohort.'),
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
      const split = computeBalanceSplit(
        targetCourse.pricing.ngn_standard,
        targetCourse.pricing.ngn_deposit
      );
      const safeCapacity = Math.min(500, Math.max(1, Math.round(Number(draftCohort.capacity) || 20)));
      const safeSessionCount = Math.min(
        30,
        Math.max(1, Math.round(Number(draftCohort.sessionCount) || 4))
      );
      const safeSeatsLeft = Math.min(
        safeCapacity,
        Math.max(0, safeCapacity - draftCohortMetrics.enrolledSeats)
      );
      const safeEbLimit = Math.min(
        safeCapacity,
        Math.max(0, Math.round(Number(draftCohort.earlyBird?.limit) || 0))
      );
      const safeEbLeft = Math.max(0, safeEbLimit - draftCohortMetrics.earlyBirdUsed);

      const isSelfPacedCourse =
        targetCourse.delivery_mode === 'self_paced' || targetCourse.status === 'self_paced';
      const syncedStatus: Cohort['status'] = isSelfPacedCourse
        ? 'self-paced'
        : safeSeatsLeft === 0 && draftCohort.status === 'open'
          ? 'full'
          : safeSeatsLeft > 0 && draftCohort.status === 'full'
            ? 'open'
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
        seatsLeft: safeSeatsLeft,
        depositPrice: targetCourse.pricing.ngn_deposit || draftCohort.depositPrice,
        balancePrice: split.balanceLabel || draftCohort.balancePrice,
        earlyBird: {
          ...draftCohort.earlyBird,
          active: safeEbLimit > 0,
          limit: safeEbLimit,
          seatsLeft: safeEbLeft,
        },
        tiers: draftCohort.tiers.map((tier) => {
          if (tier.id === 'early-bird') {
            return { ...tier, price: targetCourse.pricing.ngn_early_bird || tier.price, limit: safeEbLimit };
          }
          if (tier.id === 'standard') {
            return { ...tier, price: targetCourse.pricing.ngn_standard || tier.price, limit: safeCapacity };
          }
          return tier;
        }),
      };

      await updateCohort(syncedCohort);

      let sealedNote = '';
      if (cleanGroupLink.length >= 8) {
        await updateCohortPrivate({
          cohortId: syncedCohort.id,
          communityGroupLink: cleanGroupLink,
          liveSessionLink: cleanLiveLink,
          preWorkChecklistNote: cleanPreWorkNote,
        });

        const sealRes = await sealPaidCourseGroupLink(cleanGroupLink);
        if (sealRes.ok && sealRes.sealed) {
          await saveCourseDocument({ ...targetCourse, sealed_group_link: sealRes.sealed });
          sealedNote = ' & encrypted onto course checkout verification';
        } else if (sealRes.notice) {
          sealedNote = ` (Group link saved privately; encryption skipped: ${sealRes.notice})`;
        }
      }

      setDraftCohort(syncedCohort);
      setCohortDirty(false);
      setCohortNotice({
        kind: 'success',
        text: `Cohort operations saved (${safeSeatsLeft} seats left, status: ${syncedStatus})${sealedNote}.`,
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

  const handleManualSettle = async (enrollmentId: string) => {
    setSettlingEnrollmentId(enrollmentId);
    setPaystackSyncNotice(null);
    try {
      await settleInstallmentEnrollment(enrollmentId);
      setPaystackSyncNotice({
        kind: 'success',
        text: 'Marked installment balance as paid in full (₦0 remaining).',
      });
    } catch (err) {
      setPaystackSyncNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to mark installment settled.'),
      });
    } finally {
      setSettlingEnrollmentId(null);
    }
  };

  const handleDeleteEnrollmentRow = async (enrollmentId: string) => {
    const target = adminEnrollments.find((e) => e.id === enrollmentId);
    setDeletingEnrollmentId(enrollmentId);
    setPaystackSyncNotice(null);
    try {
      await deleteEnrollment(enrollmentId);
      setConfirmDeleteEnrollmentId(null);

      if (target && target.installmentStage !== 'balance') {
        const remainingForCohort = seatHoldingEnrollments.filter(
          (e) => e.id !== enrollmentId && e.cohortId === target.cohortId
        );
        const affectedCohort = cohorts.find((c) => c.id === target.cohortId);
        if (affectedCohort) {
          const ebUsed = remainingForCohort.filter(
            (e) => e.tierType === 'early_bird_full' || e.tierType === 'early_bird_installment'
          ).length;
          const nextSeatsLeft = Math.max(0, affectedCohort.capacity - remainingForCohort.length);
          const nextEbLeft = Math.max(0, (affectedCohort.earlyBird?.limit || 0) - ebUsed);
          const linkedCourse = courses.find((c) => c.id === affectedCohort.courseId);
          const isLiveCohort =
            linkedCourse?.delivery_mode !== 'self_paced' && linkedCourse?.status !== 'self_paced';
          const nextStatus =
            isLiveCohort && affectedCohort.status === 'full' && nextSeatsLeft > 0
              ? 'open'
              : affectedCohort.status;
          await updateCohort({
            ...affectedCohort,
            status: nextStatus,
            seatsLeft: nextSeatsLeft,
            earlyBird: {
              ...affectedCohort.earlyBird,
              seatsLeft: nextEbLeft,
            },
          });
          if (draftCohort.id === affectedCohort.id && !cohortDirty) {
            setDraftCohort((prev) => ({
              ...prev,
              status: nextStatus,
              seatsLeft: nextSeatsLeft,
              earlyBird: { ...prev.earlyBird, seatsLeft: nextEbLeft },
            }));
          }
        }

        if (target.accessCodeUsed) {
          const codeKey = target.accessCodeUsed.trim().toUpperCase();
          const usedCodeDoc = adminAccessCodes.find((c) => c.code.toUpperCase() === codeKey);
          if (usedCodeDoc) {
            const nextUses = seatHoldingEnrollments.filter(
              (e) =>
                e.id !== enrollmentId && e.accessCodeUsed?.trim().toUpperCase() === codeKey
            ).length;
            await saveAccessCode(
              {
                id: usedCodeDoc.id,
                code: usedCodeDoc.code,
                courseId: usedCodeDoc.courseId,
                cohortId: usedCodeDoc.cohortId,
                tierType: usedCodeDoc.tierType,
                isWaitlisted: usedCodeDoc.isWaitlisted,
                paymentPlan: usedCodeDoc.paymentPlan,
                amountLabel: usedCodeDoc.amountLabel,
                balanceLabel: usedCodeDoc.balanceLabel || '',
                balanceKobo: usedCodeDoc.balanceKobo || 0,
                amountKobo: usedCodeDoc.amountKobo,
                maxUses: usedCodeDoc.maxUses,
                usedCount: nextUses,
                active: usedCodeDoc.maxUses > 0 ? nextUses < usedCodeDoc.maxUses : usedCodeDoc.active,
                paystackFallbackUrl: usedCodeDoc.paystackFallbackUrl || '',
              },
              false
            );
          }
        }
      }

      setPaystackSyncNotice({
        kind: 'success',
        text: 'Removed enrollment entry & updated seat/code counters.',
      });
    } catch (err) {
      setPaystackSyncNotice({
        kind: 'error',
        text: formatAdminError(err, 'Unable to delete enrollment entry.'),
      });
    } finally {
      setDeletingEnrollmentId(null);
    }
  };

  const handleDeleteWaitlistRow = async (entryId: string) => {
    setDeletingWaitlistId(entryId);
    try {
      await deleteWaitlistEntry(entryId);
      setConfirmDeleteWaitlistId(null);
      setPaystackSyncNotice({
        kind: 'success',
        text: 'Removed waitlist entry from Firestore.',
      });
    } catch (err) {
      setPaystackSyncNotice({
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
      setSettingsDirty(false);
      setCohortDirty(false);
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

  const syncPaystackTransactions = useCallback(
    async (isAuto = false) => {
      if (!user || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncingPaystack(true);
      setPaystackSyncNotice(null);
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
            tierType?:
              | 'standard_full'
              | 'early_bird_full'
              | 'standard_installment'
              | 'early_bird_installment'
              | 'paystack';
            isWaitlisted?: boolean;
            paymentPlan?: 'full' | 'installment';
            installmentStage?: 'full' | 'deposit' | 'balance';
            parentReference?: string;
            balanceRemaining?: string;
            codeUsed?: string;
            level?: string;
            schoolOrStudio?: string;
            projectsReady?: string;
          }>;
        } | null = null;

        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }

        if (!data) {
          if (!isAuto) {
            const looksLikeHtml = /^\s*</i.test(rawText);
            if (response.status === 404 || looksLikeHtml) {
              setPaystackSyncNotice({
                kind: 'error',
                text: 'Paystack backend route (/api/paystack/transactions) was not found on this host (received HTML/404 instead of API JSON). Open the Dev Preview URL or redeploy the backend.',
              });
            } else {
              setPaystackSyncNotice({
                kind: 'error',
                text: `Paystack backend error (HTTP ${response.status}) on /api/paystack/transactions. Redeploy the backend and verify PAYSTACK_SECRET_KEY.`,
              });
            }
          }
          return;
        }

        if (!response.ok) {
          if (!isAuto) {
            setPaystackSyncNotice({
              kind: 'error',
              text:
                data.error ||
                data.message ||
                `Unable to sync Paystack transactions (HTTP ${response.status}).`,
            });
          }
          return;
        }

        if (data.configured === false) {
          setVerifiedPaystackRefs(null);
          if (!isAuto) {
            setPaystackSyncNotice({
              kind: 'error',
              text: 'Add PAYSTACK_SECRET_KEY in your host environment variables and redeploy to enable Paystack sync.',
            });
          }
          return;
        }

        const transactions = Array.isArray(data.transactions) ? data.transactions : [];
        setVerifiedPaystackRefs(
          transactions.map((tx) => (tx.reference || '').trim()).filter(Boolean)
        );
        let importedCount = 0;
        let settledCount = 0;
        let skippedCount = 0;
        const codeUseCounts = new Map<string, number>();
        const settledParentRefs = new Set<string>();

        // Track combined enrollments (existing + newly imported) so cohort seat math is always exact
        const combinedSeatEnrollments: Array<{
          cohortId: string;
          tierType?: string;
          codeUsed?: string;
        }> = adminEnrollments
          .filter((e) => e.installmentStage !== 'balance')
          .map((e) => ({
            cohortId: e.cohortId,
            tierType: e.tierType,
            codeUsed: e.accessCodeUsed,
          }));

        for (const tx of transactions) {
          const isBalanceStage = tx.installmentStage === 'balance';
          if (tx.codeUsed && !isBalanceStage) {
            const upper = tx.codeUsed.trim().toUpperCase();
            codeUseCounts.set(upper, (codeUseCounts.get(upper) || 0) + 1);
          }
          if (isBalanceStage && tx.parentReference) {
            settledParentRefs.add(tx.parentReference.trim());
          }
        }

        for (const tx of transactions) {
          const isBalanceStage = tx.installmentStage === 'balance';
          const resolvedStage: 'full' | 'deposit' | 'balance' =
            tx.installmentStage || (tx.paymentPlan === 'installment' ? 'deposit' : 'full');
          const resolvedSettled =
            isBalanceStage ||
            tx.paymentPlan !== 'installment' ||
            settledParentRefs.has(tx.reference);
          const resolvedBalanceRemaining = resolvedSettled
            ? '₦0 (Settled)'
            : tx.balanceRemaining || '';

          const sanitizedExpectedId = `enr_paystack_${tx.reference}`
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 120);
          const alreadyRecorded = adminEnrollments.some(
            (e) => e.paymentReference === tx.reference || e.id === sanitizedExpectedId
          );
          if (alreadyRecorded) continue;

          const matchedCohortByTx = tx.cohortId
            ? cohorts.find((ch) => ch.id === tx.cohortId)
            : undefined;
          const targetCourse =
            courses.find((c) => c.id === tx.courseId) ||
            (matchedCohortByTx
              ? courses.find((c) => c.id === matchedCohortByTx.courseId)
              : undefined) ||
            featuredCourse;
          const resolvedCohortForCourse =
            matchedCohortByTx && matchedCohortByTx.courseId === targetCourse.id
              ? matchedCohortByTx
              : resolveCourseCohort(targetCourse, cohorts) || featuredCohort;
          const targetCohortId = resolvedCohortForCourse.id;

          const safeName =
            (tx.customerName || '').trim().length >= 2
              ? tx.customerName.trim()
              : 'Foundry Student';
          const safeEmail =
            (tx.email || '').trim().length >= 5 ? tx.email.trim() : 'buyer@paystack.co';
          const safePhone =
            (tx.phone || '').trim().length >= 6 ? tx.phone.trim() : 'Provided at Paystack';

          try {
            await submitEnrollment({
              enrollmentId: sanitizedExpectedId,
              cohortId: targetCohortId,
              courseId: targetCourse.id,
              tierId: tx.tierType || 'paystack',
              tierName: tx.tierName || 'Paystack Confirmed',
              tierType: tx.tierType,
              isWaitlisted: tx.isWaitlisted,
              accessCodeUsed: tx.codeUsed,
              name: safeName,
              email: safeEmail,
              whatsapp: safePhone,
              level: tx.level || 'Student',
              schoolOrStudio: tx.schoolOrStudio || 'Paystack Checkout',
              projectsReady: tx.projectsReady || '3',
              paymentPlan: tx.paymentPlan === 'installment' ? 'installment' : 'full',
              paymentStatus: resolvedSettled ? 'confirmed' : 'deposit_paid',
              installmentStage: resolvedStage,
              parentReference: tx.parentReference,
              balanceRemaining: resolvedBalanceRemaining,
              paymentReference: tx.reference,
              amountPaid: tx.amountFormatted,
              acceptedTerms: true,
            });

            importedCount += 1;
            if (!isBalanceStage) {
              combinedSeatEnrollments.push({
                cohortId: targetCohortId,
                tierType: tx.tierType,
                codeUsed: tx.codeUsed,
              });
            }
          } catch {
            skippedCount += 1;
          }
        }

        // Propagate 2nd installment settlement onto parent deposit enrollments
        for (const parentRef of settledParentRefs) {
          const sanitizedParentId = `enr_paystack_${parentRef}`
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 120);
          const parentDoc = adminEnrollments.find(
            (e) => e.paymentReference === parentRef || e.id === sanitizedParentId
          );
          if (parentDoc?.id && parentDoc.paymentStatus === 'deposit_paid') {
            await settleInstallmentEnrollment(parentDoc.id);
            settledCount += 1;
          }
        }

        // Reconcile live access code redemption counters & seat caps deterministically
        for (const codeDoc of adminAccessCodes) {
          const paystackUses = codeUseCounts.get(codeDoc.code.toUpperCase()) || 0;
          const enrollmentUses = combinedSeatEnrollments.filter(
            (e) => e.codeUsed?.trim().toUpperCase() === codeDoc.code.toUpperCase()
          ).length;
          const liveUses = Math.max(paystackUses, enrollmentUses);
          const reachedLimit = codeDoc.maxUses > 0 && liveUses >= codeDoc.maxUses;
          const nextActive = reachedLimit ? false : codeDoc.active;
          if (codeDoc.usedCount !== liveUses || codeDoc.active !== nextActive) {
            await saveAccessCode(
              {
                id: codeDoc.id,
                code: codeDoc.code,
                courseId: codeDoc.courseId,
                cohortId: codeDoc.cohortId,
                tierType: codeDoc.tierType,
                isWaitlisted: codeDoc.isWaitlisted,
                paymentPlan: codeDoc.paymentPlan,
                amountLabel: codeDoc.amountLabel,
                balanceLabel: codeDoc.balanceLabel || '',
                balanceKobo:
                  codeDoc.balanceKobo ??
                  (codeDoc.paymentPlan === 'installment'
                    ? parseNairaToKobo(codeDoc.balanceLabel || '')
                    : 0),
                amountKobo: codeDoc.amountKobo,
                maxUses: codeDoc.maxUses,
                usedCount: liveUses,
                active: nextActive,
                paystackFallbackUrl: codeDoc.paystackFallbackUrl || '',
              },
              false
            );
          }
        }

        // Deterministically reconcile seatsLeft & earlyBird.seatsLeft for ALL cohorts
        for (const targetCohort of cohorts) {
          const seatsTaken = combinedSeatEnrollments.filter(
            (e) => e.cohortId === targetCohort.id
          ).length;
          const ebTaken = combinedSeatEnrollments.filter(
            (e) =>
              e.cohortId === targetCohort.id &&
              (e.tierType === 'early_bird_full' || e.tierType === 'early_bird_installment')
          ).length;
          const nextSeatsLeft = Math.max(0, targetCohort.capacity - seatsTaken);
          const nextEbLeft = Math.max(0, (targetCohort.earlyBird?.limit || 0) - ebTaken);
          const linkedCourse = courses.find((c) => c.id === targetCohort.courseId);
          const isLiveCohort =
            linkedCourse?.delivery_mode !== 'self_paced' && linkedCourse?.status !== 'self_paced';
          const nextStatus =
            isLiveCohort && nextSeatsLeft === 0 && targetCohort.status === 'open'
              ? 'full'
              : isLiveCohort && nextSeatsLeft > 0 && targetCohort.status === 'full'
                ? 'open'
                : targetCohort.status;

          if (
            targetCohort.seatsLeft !== nextSeatsLeft ||
            targetCohort.earlyBird?.seatsLeft !== nextEbLeft ||
            targetCohort.status !== nextStatus
          ) {
            await updateCohort({
              ...targetCohort,
              status: nextStatus,
              seatsLeft: nextSeatsLeft,
              earlyBird: {
                ...targetCohort.earlyBird,
                seatsLeft: nextEbLeft,
              },
            });
            if (draftCohort.id === targetCohort.id && !cohortDirty) {
              setDraftCohort((prev) => ({
                ...prev,
                status: nextStatus,
                seatsLeft: nextSeatsLeft,
                earlyBird: { ...prev.earlyBird, seatsLeft: nextEbLeft },
              }));
            }
          }
        }

        if (transactions.length === 0) {
          if (!isAuto) {
            setPaystackSyncNotice({
              kind: 'success',
              text: 'No successful Paystack transactions found yet.',
            });
          }
        } else if (importedCount > 0 || settledCount > 0) {
          const parts: string[] = [];
          if (importedCount > 0) {
            parts.push(`${importedCount} new payment${importedCount === 1 ? '' : 's'}`);
          }
          if (settledCount > 0) {
            parts.push(
              `${settledCount} installment deposit${settledCount === 1 ? '' : 's'} marked paid in full`
            );
          }
          setPaystackSyncNotice({
            kind: skippedCount > 0 ? 'error' : 'success',
            text: `${isAuto ? 'Auto-reconciled' : 'Synced'} ${parts.join(' & ')} from Paystack${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}.`,
          });
        } else if (skippedCount > 0) {
          setPaystackSyncNotice({
            kind: 'error',
            text: `Checked ${transactions.length} Paystack payments; ${skippedCount} could not be written (check Firestore rules or cohort IDs).`,
          });
        } else if (!isAuto) {
          setPaystackSyncNotice({
            kind: 'success',
            text: `Checked ${transactions.length} Paystack payment${transactions.length === 1 ? '' : 's'} — seats & codes reconciled.`,
          });
        } else {
          setPaystackSyncNotice({
            kind: 'success',
            text: `Auto-synced ${transactions.length} Paystack payment${transactions.length === 1 ? '' : 's'}.`,
          });
        }
      } catch (err) {
        if (!isAuto) {
          setPaystackSyncNotice({
            kind: 'error',
            text: formatAdminError(err, 'Failed to sync Paystack payments.'),
          });
        }
      } finally {
        syncInFlightRef.current = false;
        setSyncingPaystack(false);
      }
    },
    [
      user,
      adminEnrollments,
      adminAccessCodes,
      courses,
      cohorts,
      featuredCohort,
      featuredCourse,
      draftCohort.id,
      cohortDirty,
      submitEnrollment,
      settleInstallmentEnrollment,
      saveAccessCode,
      updateCohort,
    ]
  );

  useEffect(() => {
    if (!isAdmin || !adminDataReady) {
      autoSyncedRef.current = false;
      return;
    }
    if (autoSyncedRef.current) return;
    autoSyncedRef.current = true;
    void syncPaystackTransactions(true);
  }, [isAdmin, adminDataReady, syncPaystackTransactions]);

  const handleExportEnrollmentsCsv = () => {
    downloadCsv(
      courseFilterId === 'all' ? 'foundry-enrollments.csv' : `foundry-enrollments-${courseFilterId}.csv`,
      [
        'ID',
        'Name',
        'Email',
        'WhatsApp',
        'Course ID',
        'Cohort ID',
        'Tier',
        'Waitlisted',
        'Access Code',
        'Payment Plan',
        'Installment Stage',
        'Parent Deposit Ref',
        'Balance Remaining',
        'Payment Status',
        'Amount Paid',
        'Payment Reference',
        'School / Studio',
        'Level',
      ],
      filteredEnrollments.map((item) => [
        item.id,
        item.name,
        item.email,
        item.whatsapp,
        item.courseId,
        item.cohortId,
        item.tierName,
        item.isWaitlisted ? 'Yes' : 'No',
        item.accessCodeUsed || '',
        item.paymentPlan,
        item.installmentStage || (item.paymentPlan === 'installment' ? 'deposit' : 'full'),
        item.parentReference || '',
        item.balanceRemaining || '',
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

  const readOnlyCalcClass =
    'w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#D4FF3A]/35 bg-[#2A2F1E]/60 text-[#D4FF3A] font-mono font-medium tabular-nums cursor-default';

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
        {/* Architectural Metrics Bar (All auto-calculated from live Firestore state) */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Confirmed Seats
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {seatHoldingEnrollments.length}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              {financialTotals.fullPaidCount} full · {financialTotals.depositPaidCount} deposit
            </p>
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Collected Revenue
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#D4FF3A] tabular-nums">
              {financialTotals.collectedLabel}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              Pending: {financialTotals.outstandingLabel}
            </p>
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Active Codes
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {adminAccessCodes.filter((c) => c.active).length}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              {totalCodeRedemptions} total redemptions
            </p>
          </div>

          <div className="bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1">
              Waitlist Signups
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
              {adminWaitlists.length}
            </p>
            <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
              Across {courses.length} course{courses.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            {(() => {
              const isSelfPaced =
                draftCohortMetrics.linkedCourse.delivery_mode === 'self_paced' ||
                draftCohortMetrics.linkedCourse.status === 'self_paced' ||
                draftCohort.status === 'self-paced';
              return (
                <>
                  <p
                    className="text-[11px] font-mono text-[#A2A6A0] uppercase tracking-wider mb-1 truncate"
                    title={`${draftCohortMetrics.linkedCourse.title} · ${draftCohort.name}`}
                  >
                    {draftCohortMetrics.linkedCourse.title.split(':')[0]} · {draftCohort.name}{' '}
                    {isSelfPaced ? 'Enrolled' : 'Left'}
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-white tabular-nums">
                    {isSelfPaced
                      ? `${draftCohortMetrics.enrolledSeats} enrolled`
                      : `${draftCohortMetrics.seatsLeft} / ${draftCohort.capacity}`}
                  </p>
                  <p className="text-[11px] font-mono text-[#A2A6A0] mt-1 tabular-nums">
                    {isSelfPaced
                      ? 'Self-paced continuous access'
                      : `Early-bird left: ${draftCohortMetrics.earlyBirdSeatsLeft} / ${draftCohort.earlyBird.limit}`}
                  </p>
                </>
              );
            })()}
          </div>
        </div>

        {/* Top Sub-Navigation & Seed Control */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#242622] border border-[#353734] rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 p-1.5 bg-[#1C1D1B] border border-[#353734] rounded-xl w-full lg:w-auto">
            {(
              [
                { id: 'courses', label: `Courses CMS (${courses.length})` },
                { id: 'codes', label: `Access Codes (${adminAccessCodes.length})` },
                { id: 'cohorts', label: `Cohorts & Seats (${seatHoldingEnrollments.length})` },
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
                      setDraftPaidGroupLink('');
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
                        setDraftPaidGroupLink('');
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
                          setDraftPaidGroupLink('');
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
                        setDraftPaidGroupLink('');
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
                    ['course-sec-pricing', '2. Pricing & Seal'],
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

              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">
                  Cover Image URL (optional — leave blank for default studio photo)
                </label>
                <input
                  type="text"
                  value={draftCourse.cover_image_url || ''}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftCourse({ ...draftCourse, cover_image_url: e.target.value });
                  }}
                  placeholder="https://..."
                  className={inputClass}
                />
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Seat Cap</label>
                  <input
                    type="text"
                    value={draftCourse.seat_cap}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, seat_cap: e.target.value });
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Early-Bird Limit</label>
                  <input
                    type="text"
                    value={draftCourse.early_bird_limit}
                    onChange={(e) => {
                      setCourseDirty(true);
                      setDraftCourse({ ...draftCourse, early_bird_limit: e.target.value });
                    }}
                    className={inputClass}
                  />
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

            {/* 2. Pricing, Checkout Mode & Sealed Group Link */}
            <div id="course-sec-pricing" className="space-y-4 pt-6 border-t border-[#353734] scroll-mt-20">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  2. Public Pricing, Checkout Mode &amp; Paid Group Seal
                </h2>
                <p className="text-xs text-[#A2A6A0] mt-1">
                  Only <strong className="text-white">NGN Standard</strong> is displayed on public
                  cards. <strong className="text-white">NGN Balance</strong> is automatically
                  calculated from Standard minus Deposit.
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
                  <span>Show public Standard price</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftCourse.pricing.show_installments}
                    onChange={(e) => updateCoursePricing({ show_installments: e.target.checked })}
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Installments enabled (via code)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draftCourse.pricing.prefer_static_links)}
                    onChange={(e) => updateCoursePricing({ prefer_static_links: e.target.checked })}
                    className="w-4 h-4 accent-[#D4FF3A]"
                  />
                  <span>Prefer static Paystack links over dynamic checkout</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    NGN Early-Bird (Code Ref)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_early_bird}
                    onChange={(e) => updateCoursePricing({ ngn_early_bird: e.target.value })}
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
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    NGN Deposit (Code Ref)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.ngn_deposit}
                    onChange={(e) => updateCoursePricing({ ngn_deposit: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4FF3A] mb-1">
                    Standard Balance (Auto)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={coursePricingSplits.standardSplit.balanceLabel}
                    className={readOnlyCalcClass}
                    title="Automatically calculated: NGN Standard minus NGN Deposit"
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
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#353734] bg-[#222320] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <span className="text-[#A2A6A0]">
                  Auto-Calculated Installment Splits:
                </span>
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span className="text-[#DFE2E2]">
                    Standard:{' '}
                    <strong className="text-[#D4FF3A]">
                      {draftCourse.pricing.ngn_deposit || '₦0'} +{' '}
                      {coursePricingSplits.standardSplit.balanceLabel}
                    </strong>{' '}
                    = {draftCourse.pricing.ngn_standard || '₦0'}
                  </span>
                  <span className="text-[#353734]">|</span>
                  <span className="text-[#DFE2E2]">
                    Early-Bird:{' '}
                    <strong className="text-[#D4FF3A]">
                      {draftCourse.pricing.ngn_deposit || '₦0'} +{' '}
                      {coursePricingSplits.earlyBirdSplit.balanceLabel}
                    </strong>{' '}
                    = {draftCourse.pricing.ngn_early_bird || '₦0'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#353734] bg-[#222320] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
                    <Lock className="w-3.5 h-3.5 text-[#D4FF3A]" />
                    <span>Official Enrolled Course WhatsApp Group Link (Encrypted Seal)</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-mono text-[#D4FF3A]">
                      {draftCourse.sealed_group_link
                        ? 'Sealed link active in Firestore ✓'
                        : 'Not sealed yet'}
                    </span>
                    {draftCourse.sealed_group_link && (
                      <button
                        type="button"
                        onClick={() => {
                          setCourseDirty(true);
                          setDraftPaidGroupLink('');
                          setDraftCourse((prev) => ({ ...prev, sealed_group_link: '' }));
                        }}
                        className="text-[11px] font-mono text-[#FF7B7B] hover:underline cursor-pointer"
                      >
                        Clear Seal
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="url"
                  value={draftPaidGroupLink}
                  onChange={(e) => {
                    setCourseDirty(true);
                    setDraftPaidGroupLink(e.target.value);
                  }}
                  placeholder={
                    draftCourse.sealed_group_link
                      ? 'Sealed link stored safely — paste a new https://chat.whatsapp.com/... URL to replace'
                      : 'https://chat.whatsapp.com/... (only unlocked after Paystack verifies payment)'
                  }
                  className={inputClass}
                />
                <p className="text-[11px] text-[#A2A6A0]">
                  Stored AES-256-GCM encrypted so waitlist visitors cannot find the actual course
                  group link before completing Paystack payment.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Waitlist Form URL (optional external form)
                  </label>
                  <input
                    type="text"
                    value={draftCourse.pricing.waitlist_url}
                    onChange={(e) => updateCoursePricing({ waitlist_url: e.target.value })}
                    placeholder="https://... (leave blank for built-in waitlist form)"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Gumroad International USD URL (leave blank to hide Gumroad site-wide)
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

              {draftCourse.pricing.prefer_static_links && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#353734]">
                  {(
                    [
                      ['paystack_standard_url', 'Static Paystack Standard URL'],
                      ['paystack_early_url', 'Static Paystack Early-Bird URL'],
                      ['paystack_deposit_url', 'Static Paystack Deposit URL'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-xs text-[#A2A6A0] mb-1">{label}</label>
                      <input
                        type="text"
                        value={draftCourse.pricing[key]}
                        onChange={(e) => updateCoursePricing({ [key]: e.target.value })}
                        placeholder="https://paystack.com/pay/..."
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
              )}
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

        {/* SUB-TAB 3: ACCESS CODES MANAGER */}
        {adminSubTab === 'codes' && (() => {
          const normalizedTypedCode = codeText
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '');
          const matchedExistingCode = adminAccessCodes.find(
            (c) => c.code === normalizedTypedCode
          );
          const codeCourseLocked = isEditingExistingCode || Boolean(matchedExistingCode);
          const matchedExistingUses = matchedExistingCode
            ? Math.max(
                matchedExistingCode.usedCount || 0,
                liveCodeUseMap.get(matchedExistingCode.code) || 0
              )
            : 0;

          return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
            <form
              onSubmit={handleCreateAccessCode}
              className="lg:col-span-5 bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 space-y-5 h-fit"
            >
              <div className="pb-4 border-b border-[#353734] flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-[#D4FF3A] mb-1">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Anti-Fraud Access Codes</span>
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-white">
                    {codeCourseLocked ? 'Update Course Code' : 'Generate Course Code'}
                  </h2>
                </div>
                {(codeCourseLocked || codeFormDirty) && (
                  <button
                    type="button"
                    onClick={handleResetCodeForm}
                    className="px-2.5 py-1 text-[11px] font-mono rounded-lg border border-[#353734] text-[#A2A6A0] hover:text-white hover:border-[#D4FF3A] cursor-pointer"
                  >
                    New Code
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[#A2A6A0]">
                    Course {codeCourseLocked ? '(locked for existing code)' : ''}
                  </label>
                  <span className="text-[11px] font-mono text-[#D4FF3A]">
                    Linked: {codeLinkedCohort.name}
                  </span>
                </div>
                <select
                  value={codeSelectedCourse.id}
                  disabled={codeCourseLocked}
                  onChange={(e) => handleSelectCodeCourseOrTier(e.target.value, codeTierType)}
                  className={`${inputClass} ${codeCourseLocked ? 'opacity-70 cursor-not-allowed' : ''}`}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              {codeCourseCohorts.length > 1 && (
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">Target Cohort</label>
                  <select
                    value={codeLinkedCohort.id}
                    onChange={(e) => setCodeCohortId(e.target.value)}
                    className={inputClass}
                  >
                    {codeCourseCohorts.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name} ({ch.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs text-[#A2A6A0] mb-1">Code Offer Type</label>
                <select
                  value={codeTierType}
                  onChange={(e) =>
                    handleSelectCodeCourseOrTier(
                      codeSelectedCourse.id,
                      e.target.value as AccessCodeTierType
                    )
                  }
                  className={inputClass}
                >
                  <option value="early_bird_full">
                    Waitlist Early-Bird — Full Payment (marks Waitlist Verified)
                  </option>
                  <option value="early_bird_installment">
                    Waitlist Installment — 2-Part Deposit (marks Waitlist Verified)
                  </option>
                  <option value="standard_installment">
                    Standard Installment — 2-Part Deposit (Non-Waitlist Buyer)
                  </option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[#A2A6A0]">Access Code String</label>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeFormDirty(false);
                      setIsEditingExistingCode(false);
                      setCodeText(buildRandomCode(codeTierType));
                    }}
                    className="text-[11px] font-mono text-[#D4FF3A] hover:underline cursor-pointer"
                  >
                    Generate Random
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={codeText}
                  onChange={(e) => {
                    setCodeFormDirty(true);
                    setIsEditingExistingCode(false);
                    setCodeText(e.target.value.toUpperCase());
                  }}
                  placeholder="WL-EB-2027"
                  className={`${inputClass} font-mono uppercase`}
                />
                {matchedExistingCode && (
                  <p className="mt-1 text-[11px] font-mono text-[#D4FF3A]">
                    Updating existing code ({matchedExistingUses} redemption
                    {matchedExistingUses === 1 ? '' : 's'} preserved)
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    {codeTierType === 'early_bird_full'
                      ? 'Checkout Amount (NGN)'
                      : 'Deposit Now (NGN)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={codeAmountNgn}
                    onChange={(e) => {
                      setCodeFormDirty(true);
                      setCodeAmountNgn(e.target.value);
                    }}
                    placeholder="₦20,000"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Seat Cap (0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    value={codeMaxUses}
                    onChange={(e) => {
                      setCodeFormDirty(true);
                      setCodeMaxUses(Math.max(0, Number(e.target.value) || 0));
                    }}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              {codeAutoCalc.isInstallment && (
                <div className="p-3.5 rounded-xl border border-[#D4FF3A]/35 bg-[#2A2F1E]/40 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A2A6A0]">Auto-Calculated Remaining Balance</span>
                    <span className="font-mono font-semibold text-[#D4FF3A] tabular-nums">
                      {codeAutoCalc.balanceLabel}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[#DFE2E2] tabular-nums">
                    {formatNairaFromKobo(codeAutoCalc.depositKobo)} deposit +{' '}
                    {codeAutoCalc.balanceLabel} balance = {codeAutoCalc.tierTotalLabel} (
                    {codeTierType === 'early_bird_installment' ? 'Early-Bird' : 'Standard'})
                  </p>
                </div>
              )}

              {codeSelectedCourse.pricing.prefer_static_links && (
                <div>
                  <label className="block text-xs text-[#A2A6A0] mb-1">
                    Static Paystack Fallback URL
                  </label>
                  <input
                    type="url"
                    value={codeFallbackUrl}
                    onChange={(e) => {
                      setCodeFormDirty(true);
                      setCodeFallbackUrl(e.target.value);
                    }}
                    placeholder="https://paystack.com/pay/..."
                    className={inputClass}
                  />
                </div>
              )}

              <NoticeBanner notice={codeNotice} />

              <button
                type="submit"
                disabled={savingCode}
                className="w-full py-2.5 px-5 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {savingCode
                  ? 'Saving Code...'
                  : matchedExistingCode
                    ? `Update ${matchedExistingCode.code}`
                    : 'Create / Activate Code'}
              </button>
            </form>

            <div className="lg:col-span-7 bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 md:p-8 space-y-4">
              <div className="pb-4 border-b border-[#353734] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-[#D4FF3A] tabular-nums">
                    {adminAccessCodes.length} active &amp; archived codes · {totalCodeRedemptions}{' '}
                    redemptions
                  </p>
                  <h3 className="font-display text-xl font-semibold text-white">
                    Issued Course Access Codes
                  </h3>
                </div>
              </div>

              {adminAccessCodes.length === 0 ? (
                <p className="text-sm text-[#A2A6A0]">
                  No access codes generated yet. Create an Early-Bird Waitlist code to share inside
                  your waitlist WhatsApp group, plus separate Installment codes when needed.
                </p>
              ) : (
                <div className="divide-y divide-[#353734]">
                  {adminAccessCodes.map((item) => {
                    const matchedCourse = courses.find((c) => c.id === item.courseId);
                    const courseTitle = matchedCourse?.title || item.courseId;
                    const liveUsed = Math.max(
                      item.usedCount || 0,
                      liveCodeUseMap.get(item.code.toUpperCase()) || 0
                    );
                    const capReached = item.maxUses > 0 && liveUsed >= item.maxUses;
                    const remainingUses =
                      item.maxUses > 0 ? Math.max(0, item.maxUses - liveUsed) : null;
                    const whatsappMessage =
                      item.tierType === 'early_bird_full'
                        ? `Early-bird access for ${courseTitle} is now open! Go to ${window.location.origin}/courses/${matchedCourse?.slug || item.courseId}, click Reserve Seat, and enter code ${item.code} at checkout (${item.amountLabel}). Once paid, Paystack redirects straight to our official course group.`
                        : `Installment checkout for ${courseTitle} is ready (${item.amountLabel} deposit now${item.balanceLabel ? ` + ${item.balanceLabel} balance` : ''}). Enter code ${item.code} inside checkout at ${window.location.origin}/courses/${matchedCourse?.slug || item.courseId}.`;

                    return (
                      <div key={item.id} className="py-4 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                              <span className="text-sm font-bold text-white tracking-wide">
                                {item.code}
                              </span>
                              <span className="text-[#353734]">·</span>
                              <span
                                className={
                                  capReached
                                    ? 'text-[#FF7B7B]'
                                    : item.active
                                      ? 'text-[#D4FF3A]'
                                      : 'text-[#A2A6A0]'
                                }
                              >
                                {capReached ? 'Cap Reached' : item.active ? 'Active' : 'Paused'}
                              </span>
                              {item.isWaitlisted && (
                                <>
                                  <span className="text-[#353734]">·</span>
                                  <span className="text-[#D4FF3A]">Waitlist Verified</span>
                                </>
                              )}
                              <span className="text-[#353734]">·</span>
                              <span className="text-[#DFE2E2]">
                                {item.paymentPlan === 'installment' ? 'Installment' : 'Full'}
                              </span>
                            </div>
                            <p className="text-xs text-[#A2A6A0] tabular-nums">
                              {courseTitle} · <strong className="text-white">{item.amountLabel}</strong>
                              {item.balanceLabel ? ` (+ ${item.balanceLabel} balance)` : ''} · Uses:{' '}
                              <span className="text-white">
                                {liveUsed} / {item.maxUses > 0 ? item.maxUses : '∞'}
                              </span>
                              {remainingUses !== null && (
                                <span className="text-[#D4FF3A]"> ({remainingUses} left)</span>
                              )}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => void handleCopyText(`code:${item.id}`, item.code)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer"
                            >
                              <Copy className="w-3 h-3 text-[#D4FF3A]" />
                              <span>{copiedCodeId === `code:${item.id}` ? 'Copied!' : 'Copy Code'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(`wa:${item.id}`, whatsappMessage)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer"
                            >
                              <span>
                                {copiedCodeId === `wa:${item.id}` ? 'Copied!' : 'WhatsApp Msg'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCodeFormDirty(true);
                                setIsEditingExistingCode(true);
                                setCodeCourseId(item.courseId);
                                setCodeCohortId(item.cohortId);
                                setCodeTierType(item.tierType);
                                setCodeText(item.code);
                                setCodeAmountNgn(item.amountLabel);
                                setCodeMaxUses(item.maxUses);
                                setCodeFallbackUrl(item.paystackFallbackUrl || '');
                                setCodeNotice({
                                  kind: 'success',
                                  text: `Loaded ${item.code} for editing.`,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[#353734] text-[#DFE2E2] hover:border-[#D4FF3A] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void saveAccessCode(
                                  {
                                    id: item.id,
                                    code: item.code,
                                    courseId: item.courseId,
                                    cohortId: item.cohortId,
                                    tierType: item.tierType,
                                    isWaitlisted: item.isWaitlisted,
                                    paymentPlan: item.paymentPlan,
                                    amountLabel: item.amountLabel,
                                    balanceLabel: item.balanceLabel || '',
                                    balanceKobo:
                                      item.balanceKobo ??
                                      (item.paymentPlan === 'installment'
                                        ? parseNairaToKobo(item.balanceLabel || '')
                                        : 0),
                                    amountKobo: item.amountKobo,
                                    maxUses: item.maxUses,
                                    usedCount: liveUsed,
                                    active: !item.active,
                                    paystackFallbackUrl: item.paystackFallbackUrl || '',
                                  },
                                  false
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[#353734] text-[#A2A6A0] hover:text-white cursor-pointer"
                            >
                              {item.active ? 'Pause' : 'Activate'}
                            </button>
                            {confirmDeleteCodeId === item.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteAccessCode(item.id);
                                  setConfirmDeleteCodeId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FF7B7B] text-[#222320] font-semibold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCodeId(item.id)}
                                className="p-1.5 rounded-lg border border-[#353734] text-[#FF7B7B] hover:border-[#FF7B7B] cursor-pointer"
                                aria-label={`Delete code ${item.code}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {/* SUB-TAB 4: COHORTS & REGISTRATIONS */}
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
                      onClick={() => void handleCreateNextCohort(draftCohortMetrics.linkedCourse)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-lg border border-[#D4FF3A]/50 text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Plus className="w-3 h-3" />
                      <span>New Cohort</span>
                    </button>
                    {cohorts.length > 1 &&
                      draftCohortMetrics.enrolledSeats === 0 &&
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
                          <span>Delete Empty</span>
                        </button>
                      ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cohorts.map((ch) => {
                    const chCourse = courses.find((c) => c.id === ch.courseId);
                    const chEnrolled = seatHoldingEnrollments.filter(
                      (e) => e.cohortId === ch.id
                    ).length;
                    const chLeft = Math.max(0, ch.capacity - chEnrolled);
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
                            {ch.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A2A6A0] truncate tabular-nums">
                          {(chCourse?.title || ch.courseId).split(':')[0]} ·{' '}
                          {chSelfPaced
                            ? `${chEnrolled} enrolled`
                            : `${chLeft}/${ch.capacity} left`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pb-5 border-b border-[#353734] flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-[#D4FF3A]">
                    cohorts/{draftCohort.id} · {draftCohortMetrics.linkedCourse.title}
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
                      const chosen = cohorts.find((c) => c.id === e.target.value);
                      if (chosen) {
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
                      Cohort capacity status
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

                {/* Seat Cap & Auto-Calculated Seat Counters */}
                <div className="p-4 rounded-xl border border-[#353734] bg-[#222320] space-y-3">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#D4FF3A]">AUTO-CALCULATED SEAT INVENTORY</span>
                    <span className="text-[#A2A6A0] tabular-nums">
                      Enrolled: {draftCohortMetrics.enrolledSeats} · EB Used:{' '}
                      {draftCohortMetrics.earlyBirdUsed}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#A2A6A0] mb-1">
                        Total Capacity
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={draftCohort.capacity}
                        onChange={(e) => {
                          setCohortDirty(true);
                          setDraftCohort({
                            ...draftCohort,
                            capacity: Math.max(1, Number(e.target.value) || 20),
                          });
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#D4FF3A] mb-1">
                        Seats Left (Auto)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${draftCohortMetrics.seatsLeft}`}
                        className={readOnlyCalcClass}
                        title="Automatically calculated: Capacity minus enrolled seats"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#A2A6A0] mb-1">
                        Early-Bird Limit
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={draftCohort.earlyBird.limit}
                        onChange={(e) => {
                          setCohortDirty(true);
                          setDraftCohort({
                            ...draftCohort,
                            earlyBird: {
                              ...draftCohort.earlyBird,
                              limit: Math.max(0, Number(e.target.value) || 0),
                            },
                          });
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#D4FF3A] mb-1">
                        EB Left (Auto)
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={`${draftCohortMetrics.earlyBirdSeatsLeft}`}
                        className={readOnlyCalcClass}
                        title="Automatically calculated: Early-Bird Limit minus redeemed early-bird seats"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#353734] grid grid-cols-2 gap-3 text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-[#A2A6A0]">Synced Deposit: </span>
                      <span className="text-white">
                        {draftCohortMetrics.linkedCourse.pricing.ngn_deposit ||
                          draftCohort.depositPrice ||
                          '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#A2A6A0]">Auto Balance: </span>
                      <span className="text-[#D4FF3A]">
                        {
                          computeBalanceSplit(
                            draftCohortMetrics.linkedCourse.pricing.ngn_standard,
                            draftCohortMetrics.linkedCourse.pricing.ngn_deposit
                          ).balanceLabel
                        }
                      </span>
                    </div>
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
              <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                      {seatHoldingEnrollments.length} seat{seatHoldingEnrollments.length === 1 ? '' : 's'} ·{' '}
                      {financialTotals.collectedLabel} collected
                    </p>
                    <h3 className="font-display text-lg font-semibold text-white">
                      Confirmed Seats &amp; Payments
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void syncPaystackTransactions(false)}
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
                        <span>CSV ({filteredEnrollments.length})</span>
                      </button>
                    )}
                  </div>
                </div>

                {(adminEnrollments.length > 0 || adminWaitlists.length > 0) && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#7A7E78] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={enrollmentSearch}
                        onChange={(e) => setEnrollmentSearch(e.target.value)}
                        placeholder="Filter by name, email, ref, or code..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none"
                      />
                    </div>
                    {courses.length > 1 && (
                      <select
                        aria-label="Filter by course"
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
                    <select
                      aria-label="Filter payment status"
                      value={enrollmentFilter}
                      onChange={(e) =>
                        setEnrollmentFilter(
                          e.target.value as 'all' | 'deposit_paid' | 'confirmed'
                        )
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] focus:border-[#D4FF3A] focus:outline-none"
                    >
                      <option value="all">All ({adminEnrollments.length})</option>
                      <option value="confirmed">Paid in Full</option>
                      <option value="deposit_paid">Deposit Due ({financialTotals.depositPaidCount})</option>
                    </select>
                  </div>
                )}

                <NoticeBanner notice={paystackSyncNotice} />

                {(courseFilterId !== 'all' ||
                  enrollmentFilter !== 'all' ||
                  enrollmentSearch.trim() !== '') &&
                  adminEnrollments.length > 0 && (
                    <p className="text-[11px] font-mono text-[#A2A6A0] tabular-nums">
                      Showing {filteredEnrollments.length} entries ({filteredEnrollmentTotals.seats}{' '}
                      seat{filteredEnrollmentTotals.seats === 1 ? '' : 's'}) ·{' '}
                      <span className="text-[#D4FF3A]">
                        {filteredEnrollmentTotals.collectedLabel}
                      </span>{' '}
                      collected
                    </p>
                  )}

                {filteredEnrollments.length === 0 ? (
                  <p className="text-xs text-[#A2A6A0]">
                    {adminEnrollments.length === 0
                      ? 'No enrollments recorded yet.'
                      : 'No enrollments match the current filter.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#353734] max-h-80 overflow-y-auto">
                    {filteredEnrollments.map((item) => {
                      const stageLabel =
                        item.installmentStage === 'balance'
                          ? '2nd Installment Settlement ✓'
                          : item.paymentStatus === 'deposit_paid'
                            ? `Deposit Paid${
                                item.balanceRemaining ? ` · Due: ${item.balanceRemaining}` : ''
                              }`
                            : item.paymentPlan === 'installment'
                              ? 'Installment Settled ✓'
                              : 'Confirmed (Full)';
                      const rowCourse = courses.find((c) => c.id === item.courseId);
                      const trimmedRef = (item.paymentReference || '').trim();
                      const isUnverifiedRef =
                        !trimmedRef ||
                        (verifiedPaystackRefSet !== null && !verifiedPaystackRefSet.has(trimmedRef));

                      return (
                        <div key={item.id} className="py-3 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <p className="font-medium text-white tabular-nums">
                                {item.name} · {item.tierName}
                                {item.amountPaid ? ` (${item.amountPaid})` : ''}
                              </p>
                              {courses.length > 1 && rowCourse && (
                                <span className="text-[10px] font-mono text-[#A2A6A0]">
                                  · {rowCourse.title.split(':')[0]}
                                </span>
                              )}
                              {item.isWaitlisted && (
                                <span className="text-[10px] font-mono text-[#D4FF3A]">
                                  · Waitlist Verified
                                </span>
                              )}
                              {item.accessCodeUsed && (
                                <span className="text-[10px] font-mono text-[#DFE2E2]">
                                  · Code: {item.accessCodeUsed}
                                </span>
                              )}
                              {isUnverifiedRef && (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-mono text-[#FF7B7B]"
                                  title="Payment reference is missing or not matched in live Paystack transactions"
                                >
                                  · <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                  <span>Unverified Ref</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {item.paymentStatus === 'deposit_paid' && item.id && (
                                <button
                                  type="button"
                                  disabled={settlingEnrollmentId === item.id}
                                  onClick={() => void handleManualSettle(item.id!)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#D4FF3A]/50 text-[10px] font-mono text-[#D4FF3A] hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>
                                    {settlingEnrollmentId === item.id
                                      ? 'Settling...'
                                      : 'Mark Settled'}
                                  </span>
                                </button>
                              )}
                              {item.id &&
                                (confirmDeleteEnrollmentId === item.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingEnrollmentId === item.id}
                                      onClick={() => void handleDeleteEnrollmentRow(item.id!)}
                                      className="px-2 py-1 rounded bg-[#FF7B7B] text-[#222320] text-[10px] font-semibold cursor-pointer"
                                    >
                                      {deletingEnrollmentId === item.id ? '...' : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteEnrollmentId(null)}
                                      className="px-1.5 py-1 text-[10px] text-[#A2A6A0] hover:text-white cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEnrollmentId(item.id!)}
                                    aria-label={`Delete enrollment for ${item.name}`}
                                    className="p-1 rounded border border-[#353734] text-[#A2A6A0] hover:text-[#FF7B7B] hover:border-[#FF7B7B] cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                ))}
                            </div>
                          </div>
                          <p className="text-[#A2A6A0] break-words">
                            {item.email} · {item.whatsapp} · {stageLabel}
                          </p>
                          {item.parentReference && (
                            <p className="text-[11px] font-mono text-[#D4FF3A]/90 break-all">
                              Parent Deposit Ref: {item.parentReference}
                            </p>
                          )}
                          {item.paymentReference && (
                            <p className="text-[11px] font-mono text-[#7A7E78] break-all">
                              Ref: {item.paymentReference}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#D4FF3A] mb-1 tabular-nums">
                      {filteredWaitlists.length}
                      {filteredWaitlists.length !== adminWaitlists.length
                        ? ` of ${adminWaitlists.length}`
                        : ''}{' '}
                      on waitlist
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
                      <span>CSV ({filteredWaitlists.length})</span>
                    </button>
                  )}
                </div>

                {adminWaitlists.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#7A7E78] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={waitlistSearch}
                      onChange={(e) => setWaitlistSearch(e.target.value)}
                      placeholder="Search waitlist by name, email, or studio..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#353734] bg-[#222320] text-[#DFE2E2] placeholder:text-[#7A7E78] focus:border-[#D4FF3A] focus:outline-none"
                    />
                  </div>
                )}

                {filteredWaitlists.length === 0 ? (
                  <p className="text-xs text-[#A2A6A0]">
                    {adminWaitlists.length === 0
                      ? 'No waitlist entries yet.'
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
