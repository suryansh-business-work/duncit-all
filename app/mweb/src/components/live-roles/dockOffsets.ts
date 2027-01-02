/** The height the live bar takes above the bottom menu, published for what floats over Home. */
export const LIVE_DOCK_HEIGHT_VAR = '--duncit-live-dock-height';

/**
 * How far what floats above the bottom menu moves down while the menu is away.
 * The app-install bar stays where it is, so nothing above it may drop into it.
 */
export const LIVE_DOCK_SHIFT =
  'translateY(max(0px, calc(var(--duncit-bottom-nav-shift, 0px) - var(--duncit-app-banner-offset, 0px))))';

/** Publishes the bar's height for as long as it is on screen. */
export const publishDockHeight = (onHeight: (height: number) => void) => (node: HTMLElement | null) => {
  if (!node) return undefined;
  const root = document.documentElement;
  const measure = () => {
    const height = Math.ceil(node.getBoundingClientRect().height);
    root.style.setProperty(LIVE_DOCK_HEIGHT_VAR, `${height}px`);
    onHeight(height);
  };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(node);
  return () => {
    observer.disconnect();
    root.style.removeProperty(LIVE_DOCK_HEIGHT_VAR);
  };
};
