import { STUDIO_IMAGES } from '../assets/studioAssets';
import { SurfaceDitherPattern } from '../components/DitherBackdrop';
import { HeroEntrance } from '../components/MotionPrimitives';
import { StudioImage } from '../components/StudioImage';
import { useFoundry } from '../context/FoundryContext';
import { safeExternalHref } from '../utils/url';
import type { AppRoute } from '../components/Layout';

interface AboutPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  const { siteSettings } = useFoundry();

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-20">
      <HeroEntrance>
        <div className="relative overflow-hidden bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-12 items-center">
          <SurfaceDitherPattern variant="dark" />
          <div className="relative z-10 lg:col-span-5">
            <StudioImage
              src={STUDIO_IMAGES.ivoArchitectPortrait}
              alt="Inioluwa Oladipupo (IVO) in architectural studio"
              aspectClass="aspect-[3/4] rounded-2xl"
            />
          </div>

          <div className="relative z-10 lg:col-span-7">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3">About IVO</p>
          <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-[1.06] text-white [text-wrap:balance] mb-5 sm:mb-6">
            Built by an architecture student who ships code.
          </h1>
          <div className="space-y-4 sm:space-y-5 text-base md:text-lg text-[#A2A6A0] leading-relaxed max-w-[62ch] mb-7 sm:mb-8">
            <p>
              I&apos;m Inioluwa Oladipupo (IVO). Foundry started because architecture school
              teaches spatial thinking well, yet leaves graduates without the digital execution
              skills (AI direction, web building, and workflow automation) needed to ship their work
              and practice at full speed.
            </p>
            <p className="text-[#DFE2E2]">{siteSettings.founder_bio_highlight}</p>
            {safeExternalHref(siteSettings.founder_portfolio_url) && (
              <p className="text-white">
                See live architectural &amp; web work:{' '}
                <a
                  href={safeExternalHref(siteSettings.founder_portfolio_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline underline-offset-4 decoration-[#D4FF3A] hover:text-[#D4FF3A]"
                >
                  ivostudio.com.ng →
                </a>
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5 pt-5 border-t border-[#353734]">
            <button
              type="button"
              onClick={() => onNavigate('courses')}
              className="w-full sm:w-auto min-h-[44px] px-6 py-3 text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors cursor-pointer whitespace-nowrap"
            >
              See the courses
            </button>
            <button
              type="button"
              onClick={() => onNavigate('community')}
              className="w-full sm:w-auto min-h-[44px] px-5 py-3 text-sm font-medium rounded-full border border-[#353734] bg-[#222320] text-[#DFE2E2] hover:border-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Join the community
            </button>
          </div>
        </div>
      </div>
      </HeroEntrance>
    </div>
  );
}
