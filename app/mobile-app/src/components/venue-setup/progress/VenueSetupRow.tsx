import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import type { VenueSetupRow as SetupRow } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  row: SetupRow;
  onPress: () => void;
}

/** One part of the venue's setup: filled or not, what is missing, and a tap opens the page that fills it. */
export function VenueSetupRow({ row, onPress }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const title = t(row.titleKey);
  const fields = row.missingKeys.map((key) => t(key)).join(', ');
  const state = row.done
    ? t('venueSettings.progress.done')
    : t('venueSettings.progress.missing', { vars: { fields } });
  const tag = t(
    row.needed ? 'venueSettings.progress.neededTag' : 'venueSettings.progress.optionalTag',
  );
  const openColor = row.needed ? theme.warning?.val : theme.muted?.val;
  return (
    <XStack
      testID={`venue-setup-${row.key}`}
      role="button"
      tabIndex={0}
      aria-label={row.done ? `${title}. ${state}` : `${title}. ${tag}. ${state}`}
      alignItems="center"
      gap={12}
      minHeight={48}
      paddingVertical={6}
      onPress={onPress}
      pressStyle={PRESS_STYLE.surface}
    >
      <MaterialIcons
        name={row.done ? 'check-circle' : 'radio-button-unchecked'}
        size={22}
        color={row.done ? theme.success?.val : openColor}
      />
      <YStack flex={1}>
        <Text fontSize={15} fontWeight="600" color="$color">
          {title}
        </Text>
        <Text fontSize={13} color="$muted">
          {state}
        </Text>
      </YStack>
      {row.done ? null : (
        <Text fontSize={12} fontWeight="700" color={row.needed ? '$warning' : '$muted'}>
          {tag}
        </Text>
      )}
      <MaterialIcons name="chevron-right" size={22} color={theme.muted?.val} />
    </XStack>
  );
}
