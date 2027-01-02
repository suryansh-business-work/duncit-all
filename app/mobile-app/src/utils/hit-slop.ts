import { spacing } from '@duncit/auth-tokens';
import { TOUCH_TARGET } from '@duncit/buttons-native';

/**
 * The `hitSlop` that makes a control drawn `drawn` points tall (or wide) a full
 * touch target, without changing how it looks. Native twin of the mWeb theme's
 * invisible hit area.
 */
export const hitSlopFor = (drawn: number) => Math.max(0, Math.ceil((TOUCH_TARGET - drawn) / 2));

/**
 * A stand-alone text link as a full touch target: a 20pt line with `spacing.md`
 * above and below is 44. Padding, not `hitSlop`, which React Native's `Text`
 * does not take.
 */
export const TEXT_TARGET = { lineHeight: 20, paddingVertical: spacing.md } as const;
