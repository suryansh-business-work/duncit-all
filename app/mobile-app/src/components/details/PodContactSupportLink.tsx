import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { SUPPORT_FLAGS } from '@duncit/utils';

import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The quiet "Contact support" link at the foot of a pod's details. It opens a
 * new ticket, so it goes while ticket creation is switched off. */
export function PodContactSupportLink({ onPress }: Readonly<{ onPress: () => void }>) {
  const { primary } = useThemeColors();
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
      alignSelf="flex-start"
      gap={6}
      paddingHorizontal={16}
      paddingVertical={12}
    >
      <MaterialIcons name="contact-support" size={18} color={primary} />
      <Text fontSize={13} fontWeight="600" color="$accent">
        {t('mweb.podDetails.contactSupport')}
      </Text>
    </XStack>
  );
}
