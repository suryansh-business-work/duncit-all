/** Movement for those who did not ask for less of it. */
export const withMotion = <S extends object>(sx: S) => ({ '@media (prefers-reduced-motion: no-preference)': sx });

/**
 * Sections after the first rise a little as they are scrolled to. Tied to the
 * scroll by the browser itself, with no script: one that cannot, and a shopper
 * who asked for less movement, simply see them in place.
 */
export const REVEAL_SECTIONS_SX = withMotion({
  '@supports (animation-timeline: view())': {
    '@keyframes sectionIn': { from: { opacity: 0.25, transform: 'translateY(36px)' }, to: { opacity: 1, transform: 'none' } },
    '& > section ~ section': { animation: 'sectionIn linear both', animationTimeline: 'view()', animationRange: 'entry 0% entry 35%' },
  },
});
