import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

/**
 * Green "Fits your category" on a Venues list card the host may pick for a pod
 * (the venue hosts one of their categories). mWeb twin: the success Chip in
 * VenueExploreCard.
 */
export function VenueFitsBadge({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  return (
    <XStack
      testID={`venue-card-fits-${venueId}`}
      alignSelf="flex-start"
      alignItems="center"
      gap={4}
      marginTop={4}
      paddingHorizontal={8}
      height={24}
      borderRadius={999}
      borderWidth={1}
      borderColor="$success"
    >
      <MaterialIcons name="check-circle" size={14} color={success} aria-hidden />
      <Text fontSize={12} fontWeight="600" color="$success">
        {t('availability.hostTerms.fitsCategory')}
      </Text>
    </XStack>
  );
}

/**
 * "Only my categories" — one tap narrows the Venues list to the venues the
 * host may pick. mWeb twin: the toggle Chip on VenuesPage.
 */
export function VenueFitsToggle({
  selected,
  onPress,
}: Readonly<{ selected: boolean; onPress: () => void }>) {
  const { t } = useTranslation();
  const { success, onSuccess } = useThemeColors();
  const label = t('availability.hostTerms.onlyMyCategories');
  return (
    <XStack
      hitSlop={hitSlopFor(36)}
      testID="venues-only-my-categories"
      role="button"
      aria-label={label}
      aria-pressed={selected}
      accessibilityState={{ selected }}
      tabIndex={0}
      onPress={onPress}
      alignSelf="flex-start"
      alignItems="center"
      gap={6}
      height={36}
      paddingHorizontal={14}
      borderRadius={999}
      borderWidth={1}
      borderColor="$success"
      backgroundColor={selected ? '$success' : '$surface'}
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons
        name="check-circle"
        size={16}
        color={selected ? onSuccess : success}
        aria-hidden
      />
      <Text fontSize={13} fontWeight="600" color={selected ? '$onSuccess' : '$success'}>
        {label}
      </Text>
    </XStack>
  );
}
