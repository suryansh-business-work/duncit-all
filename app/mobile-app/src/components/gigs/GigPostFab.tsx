import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The floating "Post a gig" button over a gig list. mWeb twin: GigPostFab. */
export function GigPostFab({ onPress }: Readonly<{ onPress: () => void }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  return (
    <XStack
      testID="gig-post"
      role="button"
      tabIndex={0}
      aria-label={t('gigJobs.board.postGig')}
      onPress={onPress}
      position="absolute"
      right={20}
      bottom={20}
      height={52}
      paddingHorizontal={20}
      borderRadius={26}
      alignItems="center"
      gap={8}
      backgroundColor="$primary"
      pressStyle={PRESS_STYLE.solid}
    >
      <MaterialIcons name="add" size={20} color={onPrimary} />
      <Text fontSize={14} fontWeight="700" color="$onPrimary">
        {t('gigJobs.board.postGig')}
      </Text>
    </XStack>
  );
}
