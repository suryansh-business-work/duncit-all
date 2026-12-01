import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE, RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { useAiMonitoring } from './useAiMonitoring';

/**
 * "AI Monitoring" beside a control that takes an image or a file: what is
 * uploaded is checked by AI, and tapping it says what that means. The portal
 * shows the same notice in the same words.
 */
export function AiMonitoringChip() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { visible, copy } = useAiMonitoring();
  const [open, setOpen] = useState(false);
  if (!visible) return null;
  return (
    <>
      <XStack
        role="button"
        aria-label={t('aiMonitoring.ariaLabel')}
        onPress={() => setOpen(true)}
        alignSelf="flex-start"
        alignItems="center"
        gap="$1.5"
        paddingHorizontal="$2.5"
        paddingVertical="$1.5"
        hitSlop={8}
        borderRadius={RADII.pill}
        borderWidth={1}
        borderColor="$accentText"
        pressStyle={{ backgroundColor: '$hover' }}
        testID="ai-monitoring-chip"
      >
        <MaterialIcons name="smart-toy" size={MOBILE.iconSm} color={theme.accentText?.val} />
        <Text color="$accentText" fontSize="$2" fontWeight="600">
          {copy.chipLabel}
        </Text>
      </XStack>
      <TabSheet
        open={open}
        title={copy.title}
        onClose={() => setOpen(false)}
        testID="ai-monitoring-sheet"
      >
        <Text color="$muted">{copy.intro}</Text>
        {copy.points.map((point) => (
          <XStack key={point} gap="$2" alignItems="flex-start">
            <MaterialIcons
              name="check-circle-outline"
              size={MOBILE.iconSm}
              color={theme.success?.val}
              accessibilityElementsHidden
            />
            <Text flex={1}>{point}</Text>
          </XStack>
        ))}
        {copy.footnote ? (
          <Text color="$muted" fontSize="$2">
            {copy.footnote}
          </Text>
        ) : null}
        <YStack>
          <DuncitButton
            label={copy.dismissLabel}
            onPress={() => setOpen(false)}
            fullWidth
            testID="ai-monitoring-dismiss"
          />
        </YStack>
      </TabSheet>
    </>
  );
}
