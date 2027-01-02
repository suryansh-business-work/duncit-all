import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export interface SubmittedAnswer {
  qid: string;
  label: string;
  text: string;
}

/**
 * The answers just submitted, on the meeting step: one folded row naming them,
 * opening to each question and its answer. mWeb twin: survey-gate/SubmittedSummary.
 */
export function SubmittedAnswers({ items }: Readonly<{ items: readonly SubmittedAnswer[] }>) {
  const { t } = useTranslation();
  const { primary, muted } = useThemeColors();
  const [open, setOpen] = useState(false);
  const title = t('mweb.surveyGate.yourAnswers');
  if (items.length === 0) return null;

  return (
    <SurfaceCard testID="submitted-summary" padding={0} overflow="hidden">
      <XStack
        testID="submitted-summary-toggle"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-label={title}
        onPress={() => setOpen((value) => !value)}
        pressStyle={PRESS_STYLE.row}
        alignItems="center"
        gap={spacing.md}
        padding={spacing.card}
      >
        <MaterialIcons name="checklist" size={22} color={primary} />
        <YStack flex={1}>
          <Text fontSize={14} fontWeight="600" color="$color">
            {title}
          </Text>
          <Text testID="submitted-summary-preview" fontSize={12} color="$muted" numberOfLines={1}>
            {items.map((item) => item.text).join(' · ')}
          </Text>
        </YStack>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={muted} />
      </XStack>
      {open ? (
        <YStack gap={spacing.sm} paddingHorizontal={spacing.card} paddingBottom={spacing.card}>
          {items.map((item) => (
            <YStack key={item.qid} gap={1}>
              <Text fontSize={12} color="$muted">
                {item.label}
              </Text>
              <Text fontSize={14} color="$color">
                {item.text}
              </Text>
            </YStack>
          ))}
        </YStack>
      ) : null}
    </SurfaceCard>
  );
}
