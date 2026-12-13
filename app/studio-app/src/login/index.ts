/**
 * What `@/components/AuthBackground` means inside the studio apps (metro,
 * jest and tsconfig all point that one specifier here). The member app's
 * sign-in screens import their hero from it; this swaps the hero for the
 * studio app's picture slider and leaves the member app's own file — and the
 * Duncit app's sign-in screen — exactly as they are.
 */
export { AuthBackground } from '@/components/AuthBackground/AuthBackground';
export { LoginSlider as AuthHero } from './LoginSlider';

/**
 * A studio app always has its slider (its own pictures at the least), so the
 * sign-in layout is always the hero one. Branding's login image and video
 * belong to the Duncit app and are not read here.
 */
export function useAuthHeroMedia(): { videoUrl: string; imageUrl: string; hasHero: boolean } {
  return { videoUrl: '', imageUrl: '', hasHero: true };
}
