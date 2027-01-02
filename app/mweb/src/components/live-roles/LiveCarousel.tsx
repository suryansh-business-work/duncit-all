import { Children, useState, type ReactNode, type UIEvent } from 'react';
import { Box } from '@mui/material';
import { dock, radii, spacing } from '@duncit/auth-tokens';

/** How much of the next card shows beside the one in view. */
const PEEK = spacing.xxl;
const DOT = 6;

/**
 * The live cards side by side: one snaps into view at a time, with the next one
 * peeking in and a dot for each. A single card is just the card.
 */
export default function LiveCarousel({ children }: Readonly<{ children: ReactNode }>) {
  const [index, setIndex] = useState(0);
  const cards = Children.toArray(children);
  const many = cards.length > 1;

  const follow = (event: UIEvent<HTMLUListElement>) => {
    const row = event.currentTarget;
    const card = row.firstElementChild as HTMLElement;
    const step = card.offsetWidth + spacing.cardGap;
    // The last card cannot scroll to the left edge, so the end of the row is its dot.
    const atEnd = row.scrollLeft >= row.scrollWidth - row.clientWidth - 1;
    setIndex(atEnd ? cards.length - 1 : Math.round(row.scrollLeft / step));
  };
  const current = Math.min(index, cards.length - 1);

  return (
    <>
      <Box
        component="ul"
        data-testid="live-carousel"
        onScroll={many ? follow : undefined}
        sx={{
          display: 'flex',
          gap: `${spacing.cardGap}px`,
          m: 0,
          px: `${dock.inset}px`,
          // Room for the cards' shadow inside the scroller.
          pt: `${spacing.xs}px`,
          pb: `${spacing.sm}px`,
          listStyle: 'none',
          overflowX: 'auto',
          overscrollBehaviorX: 'contain',
          scrollSnapType: 'x mandatory',
          scrollPaddingInline: `${dock.inset}px`,
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
          pointerEvents: 'auto',
        }}
      >
        {cards.map((card, position) => (
          <Box
            component="li"
            // The cards keep their own keys; the slot is the place in the row.
            key={position}
            sx={{ flex: many ? `0 0 calc(100% - ${PEEK}px)` : '0 0 100%', minWidth: 0, display: 'flex', alignItems: 'stretch', scrollSnapAlign: 'start' }}
          >
            {card}
          </Box>
        ))}
      </Box>
      {many && (
        <Box
          aria-hidden
          data-testid="live-dots"
          sx={{
            display: 'flex',
            gap: `${spacing.xs}px`,
            alignSelf: 'center',
            px: `${spacing.sm}px`,
            py: `${spacing.xs}px`,
            borderRadius: `${radii.pill}px`,
            // Its own chip: the bar floats over the feed, and bare dots would
            // read as part of whatever line is behind them.
            bgcolor: 'background.paper',
            border: 1,
            borderColor: 'divider',
            boxShadow: 3,
          }}
        >
          {cards.map((_card, position) => (
            <Box
              key={position}
              data-active={position === current || undefined}
              sx={{ width: DOT, height: DOT, borderRadius: '50%', bgcolor: position === current ? 'primary.main' : 'text.disabled' }}
            />
          ))}
        </Box>
      )}
    </>
  );
}
