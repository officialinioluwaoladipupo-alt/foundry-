import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { EnrollmentModal, WaitlistModal } from './components/ActionModals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout, type AppRoute, type PolicySection } from './components/Layout';
import { PageTransition } from './components/MotionPrimitives';
import { FoundryProvider, useFoundry } from './context/FoundryContext';
import { AboutPage } from './pages/AboutPage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { CommunityPortalPage } from './pages/CommunityPortalPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { CoursesPage } from './pages/CoursesPage';
import { FreeLessonPage } from './pages/FreeLessonPage';
import { HomePage } from './pages/HomePage';
import { PoliciesPage } from './pages/PoliciesPage';
import { NotFoundPage, OnboardingPage, WaitlistThankYouPage } from './pages/StatusPages';
import { resolveCourseCohort } from './types/foundry';

const VALID_POLICIES: PolicySection[] = ['refund', 'privacy', 'terms', 'rules'];

function parseRouteFromPath(
  pathname: string,
  search: string,
  defaultLessonSlug: string
): {
  route: AppRoute;
  courseSlug?: string;
  lessonSlug?: string;
  policy?: PolicySection;
} {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const segments = cleanPath === '/' ? [] : cleanPath.slice(1).split('/');
  const base = (segments[0] || '').toLowerCase();
  const sub = segments[1] ? decodeURIComponent(segments[1]) : '';
  const searchParams = new URLSearchParams(search);
  const queryCourse = searchParams.get('course')?.trim() || undefined;

  if (segments.length === 0) {
    return { route: 'home' };
  }
  if (base === 'admin' && segments.length === 1) {
    return { route: 'admin' };
  }
  if (base === 'courses' && segments.length === 1) {
    return { route: 'courses' };
  }
  if ((base === 'courses' || base === 'course') && segments.length === 2 && sub) {
    return { route: 'course', courseSlug: sub };
  }
  if (base === 'lessons' && segments.length === 1) {
    return { route: 'lessons' };
  }
  if (base === 'lessons' && segments.length === 2 && sub) {
    return { route: 'lesson', lessonSlug: sub };
  }
  if (base === 'free-lesson' && segments.length === 1) {
    return { route: 'lesson', lessonSlug: defaultLessonSlug };
  }
  if (base === 'about' && segments.length === 1) {
    return { route: 'about' };
  }
  if (base === 'community' && segments.length === 1) {
    return { route: 'community' };
  }
  if (base === 'waitlist-thank-you' && segments.length === 1) {
    return { route: 'waitlist-thank-you', courseSlug: queryCourse };
  }
  if (base === 'onboarding' && segments.length === 1) {
    return { route: 'onboarding', courseSlug: queryCourse };
  }
  if (base === 'policies' && segments.length <= 2) {
    const policy = VALID_POLICIES.includes(sub as PolicySection)
      ? (sub as PolicySection)
      : 'refund';
    return { route: 'policies', policy };
  }

  return { route: 'not-found' };
}

function FoundryShell() {
  const { siteSettings, courses, cohorts, featuredCourse, featuredCohort } = useFoundry();
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedCourseSlug, setSelectedCourseSlug] = useState<string>(featuredCourse.slug);
  const [selectedLessonSlug, setSelectedLessonSlug] = useState<string>(
    featuredCourse.free_lesson.slug
  );
  const [policySection, setPolicySection] = useState<PolicySection>('refund');
  const [waitlistCourseId, setWaitlistCourseId] = useState<string | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState<string | null>(null);

  const syncFromLocation = useCallback(() => {
    const defaultLessonSlug = featuredCourse.free_lesson.slug || 'spot-and-fix-ai-slop';

    // Seamlessly migrate legacy #/... URLs to clean History API paths
    if (window.location.hash.startsWith('#/')) {
      const rawHash = window.location.hash.replace(/^#\/?/, '');
      const [hashPath, hashQuery] = rawHash.split('?');
      const mergedParams = new URLSearchParams(window.location.search);
      if (hashQuery) {
        const hashParams = new URLSearchParams(hashQuery);
        hashParams.forEach((val, key) => {
          if (!mergedParams.has(key)) mergedParams.set(key, val);
        });
      }
      const normalizedPath = `/${hashPath || ''}`.replace(/\/+$/, '') || '/';
      const queryString = mergedParams.toString();
      const targetUrl = queryString ? `${normalizedPath}?${queryString}` : normalizedPath;
      window.history.replaceState(null, '', targetUrl);
    }

    const parsed = parseRouteFromPath(
      window.location.pathname,
      window.location.search,
      defaultLessonSlug
    );
    setRoute(parsed.route);
    if (parsed.courseSlug) setSelectedCourseSlug(parsed.courseSlug);
    if (parsed.lessonSlug) setSelectedLessonSlug(parsed.lessonSlug);
    if (parsed.policy) setPolicySection(parsed.policy);
  }, [featuredCourse.free_lesson.slug]);

  useEffect(() => {
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [syncFromLocation]);

  const navigate = (
    nextRoute: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => {
    const nextCourseSlug = options?.courseSlug || selectedCourseSlug || featuredCourse.slug;
    const nextLessonSlug =
      options?.lessonSlug || selectedLessonSlug || featuredCourse.free_lesson.slug;
    const nextPolicy = options?.policy || policySection;

    if (options?.courseSlug) setSelectedCourseSlug(options.courseSlug);
    if (options?.lessonSlug) setSelectedLessonSlug(options.lessonSlug);
    if (options?.policy) setPolicySection(options.policy);
    setRoute(nextRoute);

    let nextPath = '/';
    if (nextRoute === 'home') nextPath = '/';
    else if (nextRoute === 'admin') nextPath = '/admin';
    else if (nextRoute === 'courses') nextPath = '/courses';
    else if (nextRoute === 'course') nextPath = `/courses/${encodeURIComponent(nextCourseSlug)}`;
    else if (nextRoute === 'lessons') nextPath = '/lessons';
    else if (nextRoute === 'lesson') nextPath = `/lessons/${encodeURIComponent(nextLessonSlug)}`;
    else if (nextRoute === 'about') nextPath = '/about';
    else if (nextRoute === 'community') nextPath = '/community';
    else if (nextRoute === 'waitlist-thank-you') {
      nextPath = options?.courseSlug
        ? `/waitlist-thank-you?course=${encodeURIComponent(options.courseSlug)}`
        : '/waitlist-thank-you';
    } else if (nextRoute === 'onboarding') {
      nextPath = options?.courseSlug
        ? `/onboarding?course=${encodeURIComponent(options.courseSlug)}`
        : '/onboarding';
    } else if (nextRoute === 'policies') {
      nextPath = `/policies/${nextPolicy}`;
    } else if (nextRoute === 'not-found') {
      nextPath = window.location.pathname || '/';
    }

    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (nextRoute !== 'not-found' && currentFull !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sync document title, meta description, OpenGraph, Twitter & canonical URLs dynamically
  useEffect(() => {
    const activeCourse =
      courses.find((c) => c.slug === selectedCourseSlug || c.id === selectedCourseSlug) ||
      featuredCourse;
    const lessonCourse =
      courses.find((c) => c.free_lesson?.slug === selectedLessonSlug) || featuredCourse;

    let title = `Foundry by IVO | ${siteSettings.tagline}`;
    let desc =
      'Practical courses in AI, web development, and workflow automation for architects who want to ship real digital work—not just collect certificates.';
    let canonicalPath = '/';

    if (route === 'admin') {
      title = 'Admin Console | Foundry by IVO';
      canonicalPath = '/admin';
    } else if (route === 'courses') {
      title = 'Courses | Foundry by IVO';
      desc =
        'Digital skills with a required build. Every Foundry track ends with a live, working output.';
      canonicalPath = '/courses';
    } else if (route === 'course') {
      title = `${activeCourse.title} | Foundry by IVO`;
      desc = activeCourse.subtitle;
      canonicalPath = `/courses/${encodeURIComponent(activeCourse.slug)}`;
    } else if (route === 'lessons') {
      title = 'Free Lessons | Foundry by IVO';
      desc = 'Free practical breakdowns and checklists for architects who build.';
      canonicalPath = '/lessons';
    } else if (route === 'lesson') {
      title = `${lessonCourse.free_lesson.title} | Foundry by IVO`;
      desc = lessonCourse.free_lesson.subtitle;
      canonicalPath = `/lessons/${encodeURIComponent(lessonCourse.free_lesson.slug)}`;
    } else if (route === 'about') {
      title = 'About IVO | Foundry by IVO';
      canonicalPath = '/about';
    } else if (route === 'community') {
      title = 'Foundry Community | Foundry by IVO';
      canonicalPath = '/community';
    } else if (route === 'waitlist-thank-you') {
      title = 'Waitlist Confirmed | Foundry by IVO';
      canonicalPath = '/waitlist-thank-you';
    } else if (route === 'onboarding') {
      title = 'Enrollment Verification | Foundry by IVO';
      canonicalPath = '/onboarding';
    } else if (route === 'policies') {
      title = 'Policies | Foundry by IVO';
      canonicalPath = `/policies/${policySection}`;
    } else if (route === 'not-found') {
      title = 'Page Not Found | Foundry by IVO';
      canonicalPath = window.location.pathname || '/';
    }

    const canonicalUrl = `https://foundry.ivostudio.com.ng${canonicalPath === '/' ? '/' : canonicalPath}`;
    document.title = title;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);

    const canonicalLink = document.querySelector('link[rel="canonical"]');
    if (canonicalLink) canonicalLink.setAttribute('href', canonicalUrl);
  }, [
    route,
    selectedCourseSlug,
    selectedLessonSlug,
    policySection,
    courses,
    featuredCourse,
    siteSettings.tagline,
  ]);

  // Strict boundary: Admin Console renders standalone outside the public visitor Layout
  if (route === 'admin') {
    return <AdminConsolePage />;
  }

  const waitlistCourse = waitlistCourseId
    ? courses.find((c) => c.id === waitlistCourseId) || featuredCourse
    : null;

  const enrollCourse = enrollCourseId
    ? courses.find((c) => c.id === enrollCourseId) || featuredCourse
    : null;

  const enrollCohort = enrollCourse
    ? resolveCourseCohort(enrollCourse, cohorts) || featuredCohort
    : null;

  const routeKey = `${route}:${route === 'course' ? selectedCourseSlug : ''}:${route === 'lesson' ? selectedLessonSlug : ''}:${route === 'policies' ? policySection : ''}`;

  return (
    <>
      <Layout route={route} onNavigate={navigate}>
        <AnimatePresence mode="wait">
          <PageTransition routeKey={routeKey}>
            {route === 'home' && (
              <HomePage
                onNavigate={navigate}
                onWaitlist={(courseId) => setWaitlistCourseId(courseId)}
                onEnroll={(courseId) => setEnrollCourseId(courseId)}
              />
            )}
            {route === 'courses' && (
              <CoursesPage
                onNavigate={navigate}
                onWaitlist={(courseId) => setWaitlistCourseId(courseId)}
                onEnroll={(courseId) => setEnrollCourseId(courseId)}
              />
            )}
            {route === 'course' && (
              <CourseDetailPage
                courseSlug={selectedCourseSlug}
                onNavigate={navigate}
                onWaitlist={(courseId) => setWaitlistCourseId(courseId)}
                onEnroll={(courseId) => setEnrollCourseId(courseId)}
              />
            )}
            {(route === 'lessons' || route === 'lesson') && (
              <FreeLessonPage
                mode={route === 'lessons' ? 'index' : 'detail'}
                lessonSlug={selectedLessonSlug}
                onNavigate={navigate}
                onWaitlist={(courseId) => setWaitlistCourseId(courseId)}
                onEnroll={(courseId) => setEnrollCourseId(courseId)}
              />
            )}
            {route === 'about' && <AboutPage onNavigate={navigate} />}
            {route === 'community' && <CommunityPortalPage onNavigate={navigate} />}
            {route === 'waitlist-thank-you' && (
              <WaitlistThankYouPage courseSlug={selectedCourseSlug} onNavigate={navigate} />
            )}
            {route === 'onboarding' && (
              <OnboardingPage courseSlug={selectedCourseSlug} onNavigate={navigate} />
            )}
            {route === 'policies' && (
              <PoliciesPage
                activeSection={policySection}
                onSelectSection={(section) => navigate('policies', { policy: section })}
              />
            )}
            {route === 'not-found' && <NotFoundPage onNavigate={navigate} />}
          </PageTransition>
        </AnimatePresence>
      </Layout>

      <AnimatePresence>
        {waitlistCourse && (
          <WaitlistModal
            key="waitlist-modal"
            course={waitlistCourse}
            onClose={() => setWaitlistCourseId(null)}
            onSuccess={() => {
              const courseSlug = waitlistCourse.slug;
              setWaitlistCourseId(null);
              navigate('waitlist-thank-you', { courseSlug });
            }}
          />
        )}

        {enrollCourse && enrollCohort && (
          <EnrollmentModal
            key="enrollment-modal"
            course={enrollCourse}
            cohort={enrollCohort}
            onClose={() => setEnrollCourseId(null)}
            onSuccess={() => {
              const courseSlug = enrollCourse.slug;
              setEnrollCourseId(null);
              navigate('onboarding', { courseSlug });
            }}
            onOpenPolicy={(policy) => {
              setEnrollCourseId(null);
              navigate('policies', { policy });
            }}
            onSwitchToWaitlist={(courseId) => {
              setEnrollCourseId(null);
              setWaitlistCourseId(courseId);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <FoundryProvider>
          <FoundryShell />
        </FoundryProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
