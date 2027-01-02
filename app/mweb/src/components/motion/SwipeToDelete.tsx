import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Box, ButtonBase, type SxProps, type Theme } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { motion } from '@duncit/auth-tokens';
import { ROW_SWIPE_ACTION_WIDTH, rowSwipeOffset, rowSwipeSettle } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';

/** Travel before a touch counts as a drag, so a tap stays a tap. */
const SLOP = 8;

const slide = (offset: number, dragging: boolean) => ({
  transform: `translateX(${offset}px)`,
  transition: dragging ? 'none' : `transform ${motion.fast}ms ${EASE_STANDARD}`,
});

interface Drag {
  x: number;
  y: number;
  from: number;
  locked: boolean;
}

interface Props {
  children: ReactNode;
  /** The same handler the row's own delete button calls, confirm step and all. */
  onDelete: () => void;
  testId: string;
  /** For the row's divider, which has to sit on this wrapper. */
  sx?: SxProps<Theme>;
}

/**
 * A touch swipe to the left that uncovers Delete. The swipe deletes nothing by
 * itself: pressing Delete is the confirm step. The row keeps its own delete
 * button, which is the keyboard and screen-reader path, so this copy is hidden
 * from both. Native twin: animations/SwipeToDelete.
 */
export default function SwipeToDelete({ children, onDelete, testId, sx }: Readonly<Props>) {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [used, setUsed] = useState(false);
  const drag = useRef<Drag | null>(null);
  const swallowClick = useRef(false);

  const start = (event: PointerEvent) => {
    swallowClick.current = false;
    if (event.pointerType === 'mouse') return;
    drag.current = { x: event.clientX, y: event.clientY, from: offset, locked: false };
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const now = drag.current;
    if (!now) return;
    const dx = event.clientX - now.x;
    const dy = event.clientY - now.y;
    if (!now.locked) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      // Mostly vertical: the page is scrolling, so the row lets go.
      if (Math.abs(dy) >= Math.abs(dx)) {
        drag.current = null;
        return;
      }
      now.locked = true;
      setUsed(true);
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setOffset(rowSwipeOffset(now.from, dx));
  };

  const release = (dx: number | null) => {
    const now = drag.current;
    drag.current = null;
    if (!now?.locked) return;
    setDragging(false);
    swallowClick.current = true;
    setOffset(dx === null ? now.from : rowSwipeSettle(rowSwipeOffset(now.from, dx)));
  };

  // The click a drag ends with is not a press, and a tap on an open row only closes it.
  const guardClick = (event: MouseEvent) => {
    const onAction = (event.target as Element).closest('[data-swipe-action]') !== null;
    if (onAction || (!swallowClick.current && offset === 0)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!swallowClick.current) setOffset(0);
    swallowClick.current = false;
  };

  return (
    <Box
      data-testid={testId}
      data-swipe-row
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={(event: PointerEvent) => release(event.clientX - (drag.current?.x ?? 0))}
      onPointerCancel={() => release(null)}
      onClickCapture={guardClick}
      sx={[
        { position: 'relative', touchAction: 'pan-y', overflow: used ? 'hidden' : 'visible' },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box sx={{ ...slide(offset, dragging), [REDUCED_MOTION]: { transition: 'none' } }}>{children}</Box>
      {used && (
        <ButtonBase
          data-swipe-action
          data-testid={`${testId}-delete`}
          aria-hidden
          tabIndex={-1}
          onClick={() => {
            setOffset(0);
            onDelete();
          }}
          sx={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: 0,
            width: ROW_SWIPE_ACTION_WIDTH,
            flexDirection: 'column',
            gap: 0.5,
            bgcolor: 'error.main',
            color: 'error.contrastText',
            typography: 'caption',
            fontWeight: 700,
            ...slide(ROW_SWIPE_ACTION_WIDTH + offset, dragging),
            [REDUCED_MOTION]: { transition: 'none' },
          }}
        >
          <DeleteOutlineIcon fontSize="small" />
          {t('mweb.common.delete')}
        </ButtonBase>
      )}
    </Box>
  );
}
