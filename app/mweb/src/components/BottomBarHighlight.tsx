import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { dock, motion } from '@duncit/auth-tokens';
import { EASE_SPRING, REDUCED_MOTION } from '../theme/motion';

/** The tint that sits behind the open tab and slides to the next one. */
export default function BottomBarHighlight({
  index,
  count,
  testId,
}: Readonly<{ index: number; count: number; testId: string }>) {
  if (index < 0) return null;
  return (
    <Box
      aria-hidden
      data-testid={testId}
      data-index={index}
      sx={(theme) => ({
        position: 'absolute',
        top: `${dock.padding}px`,
        bottom: `${dock.padding}px`,
        left: `${dock.padding}px`,
        width: `calc((100% - ${dock.padding * 2}px) / ${count})`,
        borderRadius: `${dock.pillRadius}px`,
        bgcolor: alpha(
          theme.palette.secondary.main,
          theme.palette.mode === 'dark' ? dock.pillAlphaDark : dock.pillAlphaLight,
        ),
        // Moved by transform alone, so the slide stays smooth on a slow phone.
        transform: `translateX(${index * 100}%)`,
        transition: theme.transitions.create('transform', { duration: motion.slide, easing: EASE_SPRING }),
        [REDUCED_MOTION]: { transition: 'none' },
      })}
    />
  );
}
