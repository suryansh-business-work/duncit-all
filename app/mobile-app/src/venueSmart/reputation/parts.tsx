import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** A card of the Reviews & ratings screen, with its heading. */
export function SectionCard({
  title,
  testID,
  children,
}: Readonly<{ title: string; testID: string; children: ReactNode }>) {
  return (
    <SurfaceCard testID={testID} gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {title}
      </Text>
      {children}
    </SurfaceCard>
  );
}

/** A change that went through, in one plain line read out as it appears. */
export function DoneLine({
  message,
  testID,
}: Readonly<{ message: string | null; testID: string }>) {
  if (!message) return null;
  return (
    <Text testID={testID} role="status" aria-live="polite" fontSize={14} color="$success">
      {message}
    </Text>
  );
}

/** A muted line of help under a control. */
export function HelpLine({ text, testID }: Readonly<{ text: string; testID?: string }>) {
  return (
    <Text testID={testID} fontSize={13} color="$muted">
      {text}
    </Text>
  );
}

const STARS = [1, 2, 3, 4, 5] as const;

/** A rating as five stars, announced in words. */
export function Stars({ count }: Readonly<{ count: number }>) {
  const { t } = useTranslation();
  const { warning, muted } = useThemeColors();
  return (
    <XStack
      accessible
      role="img"
      aria-label={t('venueReputation.common.stars', { vars: { count } })}
      gap={2}
    >
      {STARS.map((star) => (
        <MaterialIcons
          key={star}
          name={star <= count ? 'star' : 'star-border'}
          size={18}
          color={star <= count ? warning : muted}
        />
      ))}
    </XStack>
  );
}

const STAR_VALUES = ['all', '5', '4', '3', '2', '1'] as const;
type StarValue = (typeof STAR_VALUES)[number];

/** Filter by stars: all, or exactly one to five. */
export function StarFilter({
  value,
  onChange,
  label,
  allLabel,
  testID,
}: Readonly<{
  value: number | null;
  onChange: (next: number | null) => void;
  label: string;
  allLabel: string;
  testID: string;
}>) {
  const { t } = useTranslation();
  return (
    <StatementChoice<StarValue>
      testID={testID}
      label={label}
      options={STAR_VALUES.map((stars) => ({
        value: stars,
        label:
          stars === 'all'
            ? allLabel
            : t('venueReputation.common.stars', { vars: { count: stars } }),
      }))}
      value={STAR_VALUES.find((stars) => stars === String(value)) ?? 'all'}
      onChange={(next) => onChange(next === 'all' ? null : Number(next))}
    />
  );
}
