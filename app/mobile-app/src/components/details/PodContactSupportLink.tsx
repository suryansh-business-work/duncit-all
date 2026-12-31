import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { AIRY_SPACE } from '@/components/ui-standard';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The "Contact support" row at the foot of a pod's details. It opens a
 * new ticket, so it goes while ticket creation is switched off. */
export function PodContactSupportLink({ onPress }: Readonly<{ onPress: () => void }>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const ticketOpenOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  if (!ticketOpenOn) return null;
  return (
    <XStack
      pressStyle={PRESS_STYLE.surface}
      testID="pod-contact-support"
      role="button"
      tabIndex={0}
      aria-label={t('mweb.podDetails.contactSupport')}
      onPress={onPress}
      alignItems="center"
      justifyContent="space-between"
      minHeight={56}
      paddingHorizontal={AIRY_SPACE.gutter}
    >
      <Text fontSize={16} fontWeight="500" color="$color">
        {t('mweb.podDetails.contactSupport')}
      </Text>
      <MaterialIcons name="chevron-right" size={24} color={muted} />
    </XStack>
  );
}
