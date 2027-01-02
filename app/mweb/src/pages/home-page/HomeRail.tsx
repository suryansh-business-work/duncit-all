import { Children, isValidElement, type ReactNode } from 'react';
import { ScrollRail } from '@duncit/ui';
import { AIRY } from '../../components/ui-standard';
import DepthItem from '../../components/motion/DepthItem';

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
  /** Cards shrink and fade a little outside the reading place; default off. */
  depth?: boolean;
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
export default function HomeRail({ children, gap = AIRY.title, testId, arrows = true, alignItems, depth = false }: Readonly<Props>) {
  const entries = depth
    ? Children.toArray(children)
        .filter(isValidElement)
        .map((child) => <DepthItem key={child.key}>{child}</DepthItem>)
    : children;
  return (
    <ScrollRail gap={gap} testId={testId} sx={BLEED_SX} arrows={arrows} alignItems={alignItems}>
      {entries}
    </ScrollRail>
  );
}
