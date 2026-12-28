import { useEffect } from 'react';

/** What a full-bleed band is as wide as (theme/layout): the page without its scrollbar, which `100vw` counts in. */
export const PAGE_WIDTH_VAR = '--store-page-width';

/** Keeps `--store-page-width` at the width the page can really use, so a band's words line up with the header's. */
export function usePageWidth(): void {
  useEffect(() => {
    const root = document.documentElement;
    const measure = () => root.style.setProperty(PAGE_WIDTH_VAR, `${root.clientWidth}px`);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(root);
    return () => watcher.disconnect();
  }, []);
}
