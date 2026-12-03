import { ArrowRight } from 'lucide-react';
import { STUDIO_IMAGES } from '../assets/studioAssets';
import { StudioImage } from '../components/StudioImage';
import { useFoundry } from '../context/FoundryContext';
import type { AppRoute, PolicySection } from '../components/Layout';

interface CommunityPortalPageProps {
  onNavigate: (
    route: AppRoute,
    options?: { courseSlug?: string; lessonSlug?: string; policy?: PolicySection }
  ) => void;
}

function isExternalUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

export function CommunityPortalPage({ onNavigate }: CommunityPortalPageProps) {
  const { siteSettings, courses } = useFoundry();

  const publishedCoursesCount = courses.filter((c) => c.published).length;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-16 space-y-10 sm:space-y-12">
      {/* Public Community Intro */}
      <section className="bg-[#292B27] border border-[#353734] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-mono text-[#D4FF3A] mb-3">
            Foundry Community · Free Peer Space
          </p>
          <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight leading-[1.06] text-white mb-4">
            Foundry Community
          </h1>
          <p className="text-base md:text-lg text-[#A2A6A0] leading-relaxed mb-6">
            A peer space for architecture students and architects learning AI, web building, and
            studio automation.
          </p>

          <ul className="space-y-2 text-sm text-[#DFE2E2] mb-7">
            <li>01 · Share work in progress for honest feedback</li>
            <li>02 · Troubleshoot AI prompting and deployment roadblocks</li>
            <li>03 · Get first notice on new cohorts and open-source tools</li>
          </ul>

          {isExternalUrl(siteSettings.community_url) && (
            <div className="mb-6">
              <a
                href={siteSettings.community_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold rounded-full bg-[#D4FF3A] text-[#222320] hover:bg-[#c6f326] transition-colors whitespace-normal sm:whitespace-nowrap text-center"
              >
                <span>Join the Free Community →</span>
              </a>
            </div>
          )}

          <p className="text-xs font-mono text-[#A2A6A0] leading-relaxed">
            House rules: be kind, share real work, disclose AI usage.{' '}
            <button
              type="button"
              onClick={() => onNavigate('policies', { policy: 'rules' })}
              className="underline text-[#D4FF3A] cursor-pointer"
            >
              Read full community rules
            </button>
          </p>
        </div>

        <div className="lg:col-span-6">
          <StudioImage
            src={STUDIO_IMAGES.communityCritSession}
            alt="Foundry by IVO cohort studio critique table"
            aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full rounded-2xl"
          />
        </div>
      </section>

      {/* Community Rules & Explore Tracks */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
        <div className="bg-[#292B27] border border-[#353734] rounded-2xl p-6 sm:p-8">
          <p className="text-xs font-mono text-[#D4FF3A] mb-2">Community standards</p>
          <h2 className="font-display text-xl font-semibold text-white mb-4">
            How we work together
          </h2>
          <ul className="space-y-3 text-sm text-[#A2A6A0] leading-relaxed">
            <li>01. Be kind, constructive, and respectful to all peers.</li>
            <li>02. Share real work in progress and clearly disclose AI tool usage.</li>
            <li>03. Give actionable feedback: highlight what works and what can be sharpened.</li>
            <li>04. Respect privacy: keep screenshots and drafts confidential unless permission is granted.</li>
          </ul>
        </div>

        <div className="bg-[#D4FF3A] text-[#222320] rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div>
            <p className="text-xs font-mono text-[#222320]/80 font-medium mb-1">
              Foundry Learn · {publishedCoursesCount} Tracks
            </p>
            <h2 className="font-display text-2xl font-bold mb-2">Explore all courses</h2>
            <p className="text-sm text-[#222320]/85 leading-relaxed">
              Browse live cohorts and practical builds across web portfolios, AI workflows, and
              studio automation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('courses')}
            className="w-full py-3 px-5 text-sm font-semibold rounded-full bg-[#222320] text-white hover:bg-black transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <span>Browse Courses</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </div>
  );
}
