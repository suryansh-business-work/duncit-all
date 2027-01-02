import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** The least a star reaches above and below itself; a small one reaches further, to 44. */
const STAR_REACH = 8;

interface Props {
  value: number;
  onChange?: (n: number) => void;
  size: number;
  /** What the stars rate, for a screen reader — a product's rating unless said otherwise. */
  label?: string;
  /** Each star's own name, e.g. "3 out of 5 stars". */
  starLabel?: (n: number) => string;
  /** Each star is `${testIDPrefix}-${n}`. */
  testIDPrefix?: string;
  disabled?: boolean;
}

/** Tappable / read-only 5-star row. */
export function Stars({
  value,
  onChange,
  size,
  label,
  starLabel,
  testIDPrefix = 'star',
  disabled = false,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const reach = Math.max(STAR_REACH, hitSlopFor(size));
  if (!onChange) {
    return (
      <XStack
        gap={2}
        role="img"
        aria-label={t('mweb.a11y.starRating', { vars: { rating: value } })}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <MaterialIcons
            key={n}
            name={n <= value ? 'star' : 'star-border'}
            size={size}
            color={warning}
          />
        ))}
      </XStack>
    );
  }
  return (
    <XStack gap={2} role="radiogroup" aria-label={label ?? t('mweb.shop.rating')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <YStack
          pressStyle={PRESS_STYLE.surface}
          key={n}
          testID={`${testIDPrefix}-${n}`}
          role="radio"
          aria-checked={n === value}
          aria-label={starLabel?.(n) ?? t('mweb.a11y.rateStars', { vars: { stars: n } })}
          aria-disabled={disabled || undefined}
          tabIndex={0}
          // Stars sit 2px apart: the extra reach is vertical, so a tap on a
          // star never counts as its neighbour.
          hitSlop={{ top: reach, bottom: reach, left: 1, right: 1 }}
          onPress={disabled ? undefined : () => onChange(n)}
        >
          <MaterialIcons name={n <= value ? 'star' : 'star-border'} size={size} color={warning} />
        </YStack>
      ))}
    </XStack>
  );
}
