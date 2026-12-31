import type { ReactNode } from 'react';
import { ScrollRail } from '@duncit/ui';
import { AIRY } from '../../components/ui-standard';

interface Props {
  children: ReactNode;
  /** Space between the entries, in theme units (2 = 16px cards, 1 = 8px chips). */
  gap?: number;
  /** Optional root test id — each caller names its own rail. */
  testId?: string;
  /** The arrow buttons; off for the category tiles, where one would cover a tile. Default on. */
  arrows?: boolean;
  /** Cross-axis alignment; the cards of a rail are equally tall by default. */
  alignItems?: 'stretch' | 'flex-start';
}

/** Out of the page's gutter to the screen edges, the entries inset by the same. */
const BLEED_SX = { mx: -AIRY.gutter, px: AIRY.gutter, pb: 0 } as const;

/**
 * One sideways-scrolling Home rail: it bleeds out of the page's gutter to the
 * screen edges and insets its entries by the same, so the first card lines up
 * with the section title and the last one is visibly cut off — the only honest
 * "this scrolls" signal with no scrollbar. Left/right arrow buttons (from
 * `@duncit/ui`'s `ScrollRail`) layer over the edges for mouse/trackpad users;
 * touch keeps swiping as before. Native twin: each rail's `ScrollRail` in
 * app/mobile-app/src/components/ScrollRail.
 */
export default function HomeRail({ children, gap = AIRY.title, testId, arrows = true, alignItems }: Readonly<Props>) {
  return (
    <ScrollRail gap={gap} testId={testId} sx={BLEED_SX} arrows={arrows} alignItems={alignItems}>
      {children}
    </ScrollRail>
  );
}
