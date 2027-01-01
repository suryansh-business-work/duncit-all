import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The floating "Add post" button over a profile's posts; busy while one uploads. */
export function AddPostFab({
  uploading,
  onPress,
}: Readonly<{ uploading: boolean; onPress: () => void }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  return (
    <XStack
      testID="profile-add-post"
      role="button"
      aria-label={t('mweb.profile.addPost')}
      aria-disabled={uploading}
      aria-busy={uploading}
      tabIndex={0}
      // Guarded here rather than by dropping the handler, which Tamagui keeps.
      onPress={() => {
        if (!uploading) onPress();
      }}
      position="absolute"
      right={20}
      bottom={24}
      alignItems="center"
      gap={8}
      height={48}
      paddingHorizontal={20}
      borderRadius={24}
      backgroundColor="$primary"
      opacity={uploading ? 0.6 : 1}
      pressStyle={PRESS_STYLE.solid}
    >
      <MaterialIcons name={uploading ? 'hourglass-top' : 'add'} size={20} color={onPrimary} />
      <Text fontSize={14} fontWeight="700" color="$onPrimary">
        {t('mweb.profile.addPost')}
      </Text>
    </XStack>
  );
}
