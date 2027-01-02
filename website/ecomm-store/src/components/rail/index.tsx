import type { ReactNode } from 'react';
import { Box, Stack } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';

import { useStoreT } from '../../i18n';
import { GUTTER, PAGE_WIDTH } from '../../theme/layout';
import { CircleButton } from '../CircleButton';
import { SectionHeading } from '../SectionHeading';
import { useRail } from './useRail';

/** The rail runs to the window's right edge, so a cut-off card says there is more. */
const TRACK_SX = {
  listStyle: 'none',
  m: 0,
  p: 0,
  pr: GUTTER,
  // Past the content column too: on a window wider than it, a fixed gutter would cut the row in mid-air.
  mr: `calc(50% - ${PAGE_WIDTH} / 2)`,
  overflowX: 'auto',
  scrollSnapType: 'x proximity',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
} as const;

const ARROW_SX = { width: 48, height: 48 } as const;

interface RailProps {
  title: string;
  subtitle?: string;
  /** "View all" target; omitted hides the link. */
  viewAll?: string;
  viewAllLabel?: string;
  /** A button beside the heading. */
  actions?: ReactNode;
  /** Between the heading and the row: a rail's tabs. */
  tabs?: ReactNode;
  /** A card's width, in px. */
  cardWidth: { xs: number; md: number };
  gap?: { xs: string; md: string };
  items: { key: string; node: ReactNode }[];
}

/**
 * A titled row of cards: snap scrolling and touch drag, with arrows beside the
 * title on a desktop that switch off at either end and hide when everything
 * fits. The arrows scroll instantly for someone who asked for reduced motion.
 */
export function Rail({ title, subtitle, viewAll, viewAllLabel, actions, tabs, cardWidth, gap = { xs: '14px', md: '20px' }, items }: Readonly<RailProps>) {
  const { t } = useStoreT();
  const { track, edges, measure, scroll } = useRail(items.length);
  const fits = edges.start && edges.end;
  const arrows = fits ? null : (
    <Stack direction="row" sx={{ gap: '12px', display: { xs: 'none', md: 'flex' } }}>
      <CircleButton aria-label={t('ecommStore.slider.previous', { vars: { name: title } })} disabled={edges.start} onClick={() => scroll(-1)} sx={ARROW_SX}>
        <ChevronLeftRoundedIcon />
      </CircleButton>
      <CircleButton aria-label={t('ecommStore.slider.next', { vars: { name: title } })} disabled={edges.end} onClick={() => scroll(1)} sx={ARROW_SX}>
        <ChevronRightRoundedIcon />
      </CircleButton>
    </Stack>
  );
  return (
    <Box component="section" aria-label={title}>
      <SectionHeading title={title} subtitle={subtitle} viewAll={viewAll} viewAllLabel={viewAllLabel} actions={actions || arrows ? <>{actions}{arrows}</> : null} />
      {tabs}
      <Stack ref={track} component="ul" direction="row" aria-label={title} tabIndex={0} onScroll={measure} sx={{ ...TRACK_SX, gap }}>
        {items.map(({ key, node }) => (
          <Box component="li" key={key} sx={{ flex: { xs: `0 0 ${cardWidth.xs}px`, md: `0 0 ${cardWidth.md}px` }, scrollSnapAlign: 'start' }}>
            {node}
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
