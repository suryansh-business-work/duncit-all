import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';
import type { StudioVariant } from '@/studio/variant/studioVariants';

/** The studio's glyph and name along the top, where Venue Studio has its venue picker. */
export function StudioTitle({ studio }: Readonly<{ studio: StudioVariant }>) {
  const { t } = useStudioCopy();
  const { accent } = useThemeColors();
  return (
    <XStack testID="studio-title" flex={1} alignItems="center" gap={spacing.sm}>
      <YStack
        width={32}
        height={32}
        borderRadius={999}
        backgroundColor="$soft"
        alignItems="center"
        justifyContent="center"
      >
        <MaterialIcons name={studio.icon} size={18} color={accent} />
      </YStack>
      <Text flex={1} fontSize={17} fontWeight="700" color="$color" numberOfLines={1}>
        {t(studio.copy.name)}
      </Text>
    </XStack>
  );
}
