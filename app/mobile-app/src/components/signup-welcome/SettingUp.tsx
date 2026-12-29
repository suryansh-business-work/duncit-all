import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const STEPS = [
  { key: 'mweb.quickAuth.settingUpAccount', state: 'done' },
  { key: 'mweb.quickAuth.settingUpPods', state: 'busy' },
  { key: 'mweb.quickAuth.settingUpReady', state: 'waiting' },
] as const;

/** What a brand-new account reads while its first screen loads: what is already
 * done and what it is waiting for, instead of a bare spinner. */
export function SettingUp() {
  const { t } = useTranslation();
  const { success, muted } = useThemeColors();
  const region = useLoadingRegion(t('mweb.quickAuth.settingUpTitle'));
  const marks = {
    done: <MaterialIcons name="check-circle" size={20} color={success} />,
    busy: <Spinner size="small" color="$primary" />,
    waiting: <MaterialIcons name="radio-button-unchecked" size={20} color={muted} />,
  };

  return (
    <YStack
      testID="setting-up"
      gap={16}
      padding={20}
      borderRadius={radii.xl}
      backgroundColor="$surface"
      {...region}
    >
      <Text fontSize={18} fontWeight="700" color="$color">
        {t('mweb.quickAuth.settingUpTitle')}
      </Text>
      {STEPS.map(({ key, state }) => (
        <XStack key={key} testID={`setting-up-${state}`} alignItems="center" gap={12}>
          <YStack width={20} alignItems="center">
            {marks[state]}
          </YStack>
          <Text fontSize={14} color={state === 'waiting' ? '$muted' : '$color'}>
            {t(key)}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
