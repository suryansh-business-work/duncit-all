import { Modal } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { ScrollView, Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { venueLabel, venueSubLabel, type SwitchableVenue } from '@duncit/utils';

import { spacing } from '@duncit/auth-tokens';
import { ModalSafeArea } from '@/components/ModalSafeArea';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

interface VenuePickerSheetProps {
  open: boolean;
  venues: readonly SwitchableVenue[];
  venueId: string | null;
  onPick: (venueId: string) => void;
  onAddVenue: () => void;
  onClose: () => void;
}

/** One row of the sheet: a venue (radio) or the "Add a venue" action. */
function SheetRow({
  testID,
  title,
  subtitle,
  icon,
  role,
  checked,
  onPress,
}: Readonly<{
  testID: string;
  title: string;
  subtitle?: string;
  icon: 'check' | 'add-business' | null;
  role: 'radio' | 'button';
  checked?: boolean;
  onPress: () => void;
}>) {
  const { primary, accent } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role={role}
      aria-label={title}
      aria-checked={role === 'radio' ? checked : undefined}
      tabIndex={0}
      onPress={onPress}
      pressStyle={PRESS_STYLE.row}
      gap={12}
      alignItems="center"
      paddingVertical={12}
      paddingHorizontal={12}
      borderRadius={16}
      backgroundColor={checked ? '$soft' : 'transparent'}
    >
      {role === 'button' && icon ? <MaterialIcons name={icon} size={22} color={accent} /> : null}
      <YStack flex={1}>
        <Text
          color={role === 'button' ? '$accent' : '$color'}
          fontSize={15}
          fontWeight="600"
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text color="$muted" fontSize={12} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </YStack>
      {role === 'radio' && checked ? (
        <MaterialIcons name="check" size={20} color={primary} />
      ) : null}
    </XStack>
  );
}

/**
 * The venue picker's bottom sheet: every venue the owner has, then "Add a
 * venue" — the one place to switch venue or start registering another.
 */
export function VenuePickerSheet({
  open,
  venues,
  venueId,
  onPick,
  onAddVenue,
  onClose,
}: Readonly<VenuePickerSheetProps>) {
  const { t } = useStudioCopy();
  const heading = t('studioApp.picker.heading');
  const untitled = t('mweb.venueManagePage.untitledVenue');

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack flex={1} justifyContent="flex-end" onAccessibilityEscape={onClose}>
          <YStack
            testID="venue-picker-backdrop"
            role="button"
            aria-label={t('studioApp.picker.close')}
            importantForAccessibility="no"
            onPress={onClose}
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            backgroundColor="rgba(0,0,0,0.5)"
          />
          <YStack
            testID="venue-picker-sheet"
            backgroundColor="$surface"
            borderTopLeftRadius={28}
            borderTopRightRadius={28}
            padding={16}
            maxHeight="75%"
          >
            <ModalSafeArea edges={['bottom']}>
              <Text
                testID="venue-picker-title"
                role="heading"
                fontSize={17}
                fontWeight="600"
                color="$color"
                paddingBottom={8}
                paddingHorizontal={4}
              >
                {heading}
              </Text>
              <ScrollView showsVerticalScrollIndicator={false}>
                <YStack role="radiogroup" aria-label={heading} gap={spacing.xs}>
                  {venues.map((venue) => (
                    <SheetRow
                      key={venue.id}
                      testID={`venue-picker-option-${venue.id}`}
                      title={venueLabel(venue, untitled)}
                      subtitle={venueSubLabel(venue)}
                      icon={null}
                      role="radio"
                      checked={venue.id === venueId}
                      onPress={() => onPick(venue.id)}
                    />
                  ))}
                </YStack>
                <YStack height={1} backgroundColor="$borderColor" marginVertical={8} />
                <SheetRow
                  testID="venue-picker-add"
                  title={t('mweb.studioOptions.addVenue')}
                  icon="add-business"
                  role="button"
                  onPress={onAddVenue}
                />
              </ScrollView>
            </ModalSafeArea>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
