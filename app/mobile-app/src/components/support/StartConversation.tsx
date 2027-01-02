import type { LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** Primary "Start a conversation" action, pinned to the foot → real-time agent
 * chat. RN twin of mWeb's StartConversation. */
export function StartConversation({
  onPress,
  onLayout,
}: Readonly<{ onPress: () => void; onLayout: (event: LayoutChangeEvent) => void }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  return (
    <PinnedBottomBar testID="support-start-bar" onLayout={onLayout}>
      <YStack flex={1}>
        <DuncitButton
          testID="support-start-chat"
          label={t('mweb.common.startAConversation')}
          accessibilityLabel={t('mweb.common.startAConversationWithSupport')}
          icon={<MaterialIcons name="forum" size={20} color={onPrimary} />}
          size="lg"
          fullWidth
          onPress={onPress}
        />
      </YStack>
    </PinnedBottomBar>
  );
}
