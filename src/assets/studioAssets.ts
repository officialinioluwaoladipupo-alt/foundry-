import communityCritSessionImg from './images/community_crit_session_1796278182033.jpg';
import coursePortfolioShowcaseImg from './images/course_portfolio_showcase_1796278183056.jpg';
import foundryOgCardImg from './images/foundry_og_card_1796283666767.jpg';
import heroArchitectureStudioImg from './images/hero_architecture_studio_1796278182444.jpg';
import ivoArchitectPortraitImg from './images/ivo_architect_portrait_1796278181668.jpg';
import lessonSlopComparisonImg from './images/lesson_slop_comparison_1796278182741.jpg';

export const STUDIO_IMAGES = {
  communityCritSession: communityCritSessionImg,
  coursePortfolioShowcase: coursePortfolioShowcaseImg,
  foundryOgCard: foundryOgCardImg,
  heroArchitectureStudio: heroArchitectureStudioImg,
  ivoArchitectPortrait: ivoArchitectPortraitImg,
  lessonSlopComparison: lessonSlopComparisonImg,
} as const;

export const DEFAULT_COURSE_COVERS = [
  coursePortfolioShowcaseImg,
  lessonSlopComparisonImg,
  communityCritSessionImg,
] as const;

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/community_crit_session_1796278182033.jpg': communityCritSessionImg,
  '/src/assets/images/course_portfolio_showcase_1796278183056.jpg': coursePortfolioShowcaseImg,
  '/src/assets/images/foundry_og_card_1796283666767.jpg': foundryOgCardImg,
  '/src/assets/images/hero_architecture_studio_1796278182444.jpg': heroArchitectureStudioImg,
  '/src/assets/images/ivo_architect_portrait_1796278181668.jpg': ivoArchitectPortraitImg,
  '/src/assets/images/lesson_slop_comparison_1796278182741.jpg': lessonSlopComparisonImg,
};

export function resolveCourseCoverImage(coverUrl: string | undefined, idx = 0): string {
  const trimmed = (coverUrl || '').trim();
  if (trimmed && LEGACY_ASSET_MAP[trimmed]) {
    return LEGACY_ASSET_MAP[trimmed];
  }
  if (/^https?:\/\//i.test(trimmed) || (trimmed.startsWith('/') && !trimmed.startsWith('/src/'))) {
    return trimmed;
  }
  return DEFAULT_COURSE_COVERS[idx % DEFAULT_COURSE_COVERS.length];
}
