import { PAGE_WIDTH_VAR } from '../lib/usePageWidth';
import { STORE_TOKENS as T } from './tokens';

/** The page's usable width; `100vw` until the browser has measured it (usePageWidth). */
export const PAGE_WIDTH = `var(${PAGE_WIDTH_VAR}, 100vw)`;

/** The page's side gutters, in px. */
export const GUTTER = { xs: '20px', md: '80px' } as const;

/** The air between two sections of a page, in px. */
export const SECTION_GAP = { xs: '56px', md: '112px' } as const;

/** The centred content column every band of a page lines up with. */
export const CONTENT_SX = { width: '100%', maxWidth: T.contentMax, mx: 'auto', px: GUTTER } as const;

/** Lets a band inside the content column run to both edges of the window. */
export const FULL_BLEED_SX = { width: PAGE_WIDTH, ml: `calc(50% - ${PAGE_WIDTH} / 2)` } as const;

/** Words on the left, rows on the right: pods, roles, a product's facts and questions. */
export const SPLIT_SX = {
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 4fr) minmax(0, 7fr)' },
  columnGap: '64px',
  rowGap: '28px',
} as const;
