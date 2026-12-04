import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFoundry } from '../context/FoundryContext';
import { DitherBackdrop } from './DitherBackdrop';
import { EASE_ARCHITECTURAL } from './MotionPrimitives';
import { safeExternalHref } from '../utils/url';

export type AppRoute =
  | 'home'
  | 'courses'
  | 'course'
  | 'lessons'
  | 'lesson'
  | 'about'
  | 'community'
  | 'waitlist-thank-you'
  | 'onboarding'
  | 'policies'
  | 'admin'
  | 'not-found';

export type PolicySection = 'refund' | 'privacy' | 'terms' | 'rules';

interface LayoutProps {
  route: AppRoute;
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => void;
  children: React.ReactNode;
}

export function Layout({ route, onNavigate, children }: LayoutProps) {
  const { siteSettings, isAdmin } = useFoundry();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { label: string; route: AppRoute }[] = [
    { label: 'Home', route: 'home' },
    { label: 'Courses', route: 'courses' },
    { label: 'Free Lessons', route: 'lessons' },
    { label: 'About', route: 'about' },
    { label: 'Community', route: 'community' },
  ];

  const handleNav = (
    target: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => {
    setMobileMenuOpen(false);
    onNavigate(target, options);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#222320] text-[#DFE2E2] overflow-x-clip">
      <DitherBackdrop />

      {/* Floating Graphite 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 pt-3 sm:pt-4 px-4 sm:px-6 bg-gradient-to-b from-[#222320] via-[#222320]/90 to-transparent">
        <div className="max-w-[1200px] mx-auto bg-[#292B27]/95 backdrop-blur-md border border-[#353734] rounded-2xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="inline-flex items-center gap-1.5 font-display text-base sm:text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <span>Foundry</span>
            <span className="border border-[#D4FF3A] px-2 py-0.5 text-sm font-medium text-[#DFE2E2] group-hover:bg-[#D4FF3A] group-hover:text-[#222320] transition-colors">
              by IVO
            </span>
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            {navItems.map((item) => {
              const isActive =
                route === item.route ||
                (item.route === 'courses' && route === 'course') ||
                (item.route === 'lessons' && route === 'lesson');
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => handleNav(item.route)}
                  className={`relative text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors py-1.5 ${
                    isActive ? 'text-white' : 'text-[#A2A6A0] hover:text-white'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="foundry-nav-underline"
                      transition={{ duration: 0.22, ease: EASE_ARCHITECTURAL }}
                      className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#D4FF3A]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Multi-course primary navigation CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('courses')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-sm font-medium rounded-full border border-[#D4FF3A] text-white hover:bg-[#D4FF3A] hover:text-[#222320] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Courses
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl text-[#DFE2E2] border border-[#353734] bg-[#222320] cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet navigation drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: EASE_ARCHITECTURAL }}
              className="lg:hidden max-w-[1200px] mx-auto mt-2 rounded-2xl border border-[#353734] bg-[#292B27] px-5 py-4 space-y-3 max-h-[calc(100vh-5.5rem)] overflow-y-auto shadow-2xl"
            >
              <div className="flex flex-col space-y-1">
                {navItems.map((item) => {
                  const isActive =
                    route === item.route ||
                    (item.route === 'courses' && route === 'course') ||
                    (item.route === 'lessons' && route === 'lesson');
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleNav(item.route)}
                      className={`text-left text-base font-medium min-h-[44px] px-2 rounded-lg flex items-center cursor-pointer transition-colors ${
                        isActive ? 'text-[#D4FF3A] bg-[#222320]/60' : 'text-[#DFE2E2] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <div className="pt-3 border-t border-[#353734]">
                <button
                  type="button"
                  onClick={() => handleNav('courses')}
                  className="w-full min-h-[44px] py-3 px-4 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer"
                >
                  Explore Courses
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1">{children}</main>

      {/* Editorial Charcoal Footer */}
      <footer className="relative z-[5] border-t border-[#353734] bg-[#222320]/95 mt-14 sm:mt-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-1.5 font-display text-lg font-semibold text-white">
              <span>Foundry</span>
              <span className="border border-[#D4FF3A] px-2 py-0.5 text-sm font-medium text-[#DFE2E2]">
                by IVO
              </span>
            </div>
            <p className="text-sm text-[#DFE2E2] max-w-sm leading-relaxed">
              Foundry by IVO — {siteSettings.tagline}
            </p>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-sm text-[#A2A6A0] pt-1">
              {safeExternalHref(siteSettings.social_links.instagram) && (
                <a
                  href={safeExternalHref(siteSettings.social_links.instagram)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#D4FF3A] transition-colors"
                >
                  Instagram
                </a>
              )}
              {safeExternalHref(siteSettings.social_links.x) && (
                <>
                  <span className="text-[#353734]" aria-hidden="true">·</span>
                  <a
                    href={safeExternalHref(siteSettings.social_links.x)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#D4FF3A] transition-colors"
                  >
                    X
                  </a>
                </>
              )}
              {safeExternalHref(siteSettings.social_links.linkedin) && (
                <>
                  <span className="text-[#353734]" aria-hidden="true">·</span>
                  <a
                    href={safeExternalHref(siteSettings.social_links.linkedin)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#D4FF3A] transition-colors"
                  >
                    LinkedIn
                  </a>
                </>
              )}
              {safeExternalHref(siteSettings.social_links.youtube) && (
                <>
                  <span className="text-[#353734]" aria-hidden="true">·</span>
                  <a
                    href={safeExternalHref(siteSettings.social_links.youtube)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#D4FF3A] transition-colors"
                  >
                    YouTube
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
            <div className="space-y-3">
              <p className="font-display font-semibold text-white">Explore</p>
              <div className="flex flex-col space-y-2 text-[#A2A6A0]">
                <button
                  type="button"
                  onClick={() => handleNav('courses')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Courses
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('lessons')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Free Lessons
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('community')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Community
                </button>
                <a
                  href="mailto:inioluwa@ivostudio.com.ng"
                  className="hover:text-white transition-colors"
                >
                  Contact
                </a>
              </div>
            </div>

            <div className="space-y-3">
              <p className="font-display font-semibold text-white">Portal</p>
              <div className="flex flex-col space-y-2 text-[#A2A6A0]">
                <button
                  type="button"
                  onClick={() => handleNav('about')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  About IVO
                </button>
                {safeExternalHref(siteSettings.founder_portfolio_url) && (
                  <a
                    href={safeExternalHref(siteSettings.founder_portfolio_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#D4FF3A] transition-colors"
                  >
                    ivostudio.com.ng
                  </a>
                )}
                {isAdmin && (
                  <a
                    href="/admin"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-left hover:text-[#D4FF3A] transition-colors"
                  >
                    Admin Console ↗
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <p className="font-display font-semibold text-white">Policies</p>
              <div className="flex flex-col space-y-2 text-[#A2A6A0]">
                <button
                  type="button"
                  onClick={() => handleNav('policies', { policy: 'refund' })}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Refund policy
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('policies', { policy: 'privacy' })}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Privacy
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('policies', { policy: 'terms' })}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Terms
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 border-t border-[#353734] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#A2A6A0]">
          <span>
            © {siteSettings.current_year} Foundry by IVO. Built by Inioluwa Oladipupo.
          </span>
          <span>Every course produces a working deliverable.</span>
        </div>
      </footer>
    </div>
  );
}
