import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The invitation to a viewer who is not a freelancer yet. mWeb twin: GigFreelancerBanner. */
export function GigFreelancerBanner({ onJoin }: Readonly<{ onJoin: () => void }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  return (
    <XStack
      testID="gig-freelancer-banner"
      role="button"
      tabIndex={0}
      aria-label={t('gigJobs.board.joinTitle')}
      onPress={onJoin}
      alignItems="center"
      gap={12}
      paddingHorizontal={16}
      paddingVertical={12}
      borderRadius={20}
      backgroundColor="$soft"
      pressStyle={PRESS_STYLE.control}
    >
      <MaterialIcons name="person-outline" size={22} color={accent} />
      <YStack flex={1}>
        <Text fontSize={13.5} fontWeight="700" color="$color">
          {t('gigJobs.board.joinTitle')}
        </Text>
        <Text fontSize={12.5} color="$muted">
          {t('gigJobs.board.joinSub')}
        </Text>
      </YStack>
      <MaterialIcons name="arrow-forward" size={20} color={accent} />
    </XStack>
  );
}
