import { useEffect, useState } from 'react';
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
import { OnboardingPage, WaitlistThankYouPage } from './pages/StatusPages';

function FoundryShell() {
  const { siteSettings, courses, cohorts, featuredCourse, featuredCohort } = useFoundry();
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedCourseSlug, setSelectedCourseSlug] = useState<string>('14-day-portfolio');
  const [selectedLessonSlug, setSelectedLessonSlug] = useState<string>('spot-and-fix-ai-slop');
  const [policySection, setPolicySection] = useState<PolicySection>('refund');
  const [waitlistCourseId, setWaitlistCourseId] = useState<string | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState<string | null>(null);

  // Sync route from URL hash
  useEffect(() => {
    const syncFromHash = () => {
      const rawHash = window.location.hash.replace(/^#\/?/, '');
      const [hash] = rawHash.split('?');
      if (!hash) {
        setRoute('home');
        return;
      }
      const [base, sub] = hash.split('/');
      if (base === 'admin') {
        setRoute('admin');
      } else if (base === 'courses' && sub) {
        setRoute('course');
        setSelectedCourseSlug(sub);
      } else if (base === 'course') {
        setRoute('course');
        if (sub) setSelectedCourseSlug(sub);
      } else if (base === 'lessons' && sub) {
        setRoute('lesson');
        setSelectedLessonSlug(sub);
      } else if (base === 'lessons') {
        setRoute('lessons');
      } else if (base === 'free-lesson') {
        setRoute('lesson');
        setSelectedLessonSlug('spot-and-fix-ai-slop');
      } else if (
        base === 'courses' ||
        base === 'about' ||
        base === 'community' ||
        base === 'waitlist-thank-you' ||
        base === 'onboarding'
      ) {
        setRoute(base);
      } else if (base === 'policies') {
        setRoute('policies');
        if (sub === 'refund' || sub === 'privacy' || sub === 'terms' || sub === 'rules') {
          setPolicySection(sub);
        }
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const navigate = (
    nextRoute: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => {
    const nextCourseSlug = options?.courseSlug || selectedCourseSlug || featuredCourse.slug;
    const nextLessonSlug =
      options?.lessonSlug || selectedLessonSlug || featuredCourse.free_lesson.slug;

    if (options?.courseSlug) setSelectedCourseSlug(options.courseSlug);
    if (options?.lessonSlug) setSelectedLessonSlug(options.lessonSlug);
    if (options?.policy) setPolicySection(options.policy);
    setRoute(nextRoute);

    let nextHash = `#/${nextRoute}`;
    if (nextRoute === 'home') nextHash = '#/';
    if (nextRoute === 'admin') nextHash = '#/admin';
    if (nextRoute === 'course') nextHash = `#/courses/${nextCourseSlug}`;
    if (nextRoute === 'lessons') nextHash = '#/lessons';
    if (nextRoute === 'lesson') nextHash = `#/lessons/${nextLessonSlug}`;
    if (nextRoute === 'policies') nextHash = `#/policies/${options?.policy || policySection}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sync document title & meta description dynamically
  useEffect(() => {
    const activeCourse =
      courses.find((c) => c.slug === selectedCourseSlug || c.id === selectedCourseSlug) ||
      featuredCourse;
    const lessonCourse =
      courses.find((c) => c.free_lesson?.slug === selectedLessonSlug) || featuredCourse;

    let title = `Foundry by IVO | ${siteSettings.tagline}`;
    let desc =
      'Practical courses in AI, web development, and workflow automation for architects who want to ship real digital work—not just collect certificates.';

    if (route === 'admin') {
      title = 'Admin Console | Foundry by IVO';
    } else if (route === 'courses') {
      title = 'Courses | Foundry by IVO';
      desc =
        'Digital skills with a required build. Every Foundry track ends with a live, working output.';
    } else if (route === 'course') {
      title = `${activeCourse.title} | Foundry by IVO`;
      desc = activeCourse.subtitle;
    } else if (route === 'lessons') {
      title = 'Free Lessons | Foundry by IVO';
      desc = 'Free practical breakdowns and checklists for architects who build.';
    } else if (route === 'lesson') {
      title = `${lessonCourse.free_lesson.title} | Foundry by IVO`;
      desc = lessonCourse.free_lesson.subtitle;
    } else if (route === 'about') {
      title = 'About IVO | Foundry by IVO';
    } else if (route === 'community') {
      title = 'Foundry Community | Foundry by IVO';
    } else if (route === 'policies') {
      title = 'Policies | Foundry by IVO';
    }

    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
  }, [route, selectedCourseSlug, selectedLessonSlug, courses, featuredCourse, siteSettings.tagline]);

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
    ? cohorts.find((ch) => ch.courseId === enrollCourse.id) || featuredCohort
    : null;

  const routeKey = `${route}:${route === 'course' ? selectedCourseSlug : ''}:${route === 'lesson' ? selectedLessonSlug : ''}:${route === 'policies' ? policySection : ''}`;

  return (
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
          {route === 'waitlist-thank-you' && <WaitlistThankYouPage onNavigate={navigate} />}
          {route === 'onboarding' && <OnboardingPage onNavigate={navigate} />}
          {route === 'policies' && (
            <PoliciesPage
              activeSection={policySection}
              onSelectSection={(section) => navigate('policies', { policy: section })}
            />
          )}
        </PageTransition>
      </AnimatePresence>

      <AnimatePresence>
        {waitlistCourse && (
          <WaitlistModal
            key="waitlist-modal"
            course={waitlistCourse}
            onClose={() => setWaitlistCourseId(null)}
            onSuccess={() => {
              setWaitlistCourseId(null);
              navigate('waitlist-thank-you');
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
              setEnrollCourseId(null);
              navigate('onboarding');
            }}
            onOpenPolicy={(policy) => {
              setEnrollCourseId(null);
              navigate('policies', { policy });
            }}
          />
        )}
      </AnimatePresence>
    </Layout>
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
