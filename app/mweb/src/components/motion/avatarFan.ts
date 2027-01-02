import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';
import { EASE_SPRING, REDUCED_MOTION } from '../../theme/motion';

const fan = keyframes({
  from: { opacity: 0, transform: 'translateX(var(--fan-from))' },
  to: { opacity: 1, transform: 'none' },
});

/**
 * For an AvatarGroup's `sx`: the faces start stacked on the first one and fan
 * out to their places. `step` is the distance between two faces. Native twin:
 * the Animated wrapper in AttendeeAvatarGroup.
 */
export function avatarFanSx(shown: number, step: number) {
  // The group is laid out row-reverse: the first child is the right-most face.
  const places = Object.fromEntries(
    Array.from({ length: shown }, (_, child) => [
      `& .MuiAvatar-root:nth-of-type(${child + 1})`,
      { '--fan-from': `${(child + 1 - shown) * step}px` },
    ]),
  );
  return {
    ...places,
    '& .MuiAvatar-root': {
      animation: `${fan} ${motion.slide}ms ${EASE_SPRING} both`,
      [REDUCED_MOTION]: { animation: 'none' },
    },
  };
}
