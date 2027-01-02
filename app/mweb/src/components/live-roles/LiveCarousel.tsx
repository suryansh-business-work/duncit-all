import { Children, useState, type ReactNode, type UIEvent } from 'react';
import { Box } from '@mui/material';
import { radii, spacing } from '@duncit/auth-tokens';

/** A card never grows wider than a phone's, on a tablet or a fold opened out. */
const MAX_CARD = 480;
/** From the screen's edge to the card being read; the neighbours peek into it. */
const SIDE = spacing.xl;
const GAP = spacing.sm;
const CARD_WIDTH = `min(calc(100% - ${SIDE * 2}px), ${MAX_CARD}px)`;
const DOT = 6;
const ACTIVE_DOT = DOT * 3;

interface Props {
  children: ReactNode;
  /** While the page is read: no dots. */
  compact: boolean;
}

/**
 * The live strip: one card sits in the middle; two or more swipe and snap, with
 * the neighbours peeking in and a dot for each.
 */
export default function LiveCarousel({ children, compact }: Readonly<Props>) {
  const [index, setIndex] = useState(0);
  const cards = Children.toArray(children);

  if (cards.length === 1) {
    return (
      <Box
        data-testid="live-single"
        sx={{ width: CARD_WIDTH, alignSelf: 'center', display: 'flex', pb: compact ? 0 : `${spacing.md}px`, pointerEvents: 'auto' }}
      >
        {cards}
      </Box>
    );
  }

  const follow = (event: UIEvent<HTMLUListElement>) => {
    const row = event.currentTarget;
    const step = (row.firstElementChild as HTMLElement).offsetWidth + GAP;
    setIndex(Math.max(0, Math.round(row.scrollLeft / step)));
  };
  const current = Math.min(index, cards.length - 1);

  return (
    <>
      <Box
        component="ul"
        data-testid="live-carousel"
        onScroll={follow}
        sx={{
          display: 'flex',
          gap: `${GAP}px`,
          m: 0,
          p: 0,
          pt: `${spacing.md}px`,
          pb: `${spacing.sm}px`,
          listStyle: 'none',
          overflowX: 'auto',
          overscrollBehaviorX: 'contain',
          scrollSnapType: 'x mandatory',
          scrollPaddingInlineStart: `${SIDE}px`,
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
          pointerEvents: 'auto',
          // The side room is drawn as two empty slots: padding would change what
          // the cards' percentage width is measured against.
          '&::before': { content: '""', flex: `0 0 ${SIDE - GAP}px` },
          // Enough room after the last card for it to snap to the reading place.
          '&::after': { content: '""', flex: `0 0 calc(100% - ${SIDE + GAP}px - ${CARD_WIDTH})` },
        }}
      >
        {cards.map((card, position) => (
          <Box
            component="li"
            // The cards keep their own keys; the slot is the place in the row.
            key={position}
            sx={{ flex: `0 0 ${CARD_WIDTH}`, minWidth: 0, display: 'flex', alignItems: 'stretch', scrollSnapAlign: 'start' }}
          >
            {card}
          </Box>
        ))}
      </Box>
      {!compact && (
        <Box aria-hidden data-testid="live-dots" sx={{ display: 'flex', gap: `${spacing.xs}px`, alignSelf: 'center' }}>
          {cards.map((_card, position) => (
            <Box
              key={position}
              data-active={position === current || undefined}
              sx={{
                width: position === current ? ACTIVE_DOT : DOT,
                height: DOT,
                borderRadius: `${radii.pill}px`,
                bgcolor: position === current ? 'primary.main' : 'divider',
              }}
            />
          ))}
        </Box>
      )}
    </>
  );
}
