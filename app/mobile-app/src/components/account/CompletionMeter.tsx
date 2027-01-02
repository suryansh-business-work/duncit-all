import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useTranslation } from '@/hooks/useTranslation';
import { profileCompletion, type ProfileForCompletion } from '@/utils/profile-completion';

export interface CompletionMeterProps {
  profile: ProfileForCompletion;
  /** Opens the editor; offered while something is still missing. */
  onFinish?: () => void;
}

/** How complete the profile is, with the way to finish it. Computes the
 * percentage via the shared pure helper (RN twin of mWeb's CompletionMeter). */
export function CompletionMeter({ profile, onFinish }: Readonly<CompletionMeterProps>) {
  const { t } = useTranslation();
  const percent = profileCompletion(profile);

  return (
    <YStack
      testID="profile-completion"
      gap={12}
      padding={16}
      borderRadius={20}
      backgroundColor="$surface"
    >
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <Text
          flexShrink={1}
          testID="profile-completion-value"
          fontSize={14}
          fontWeight="700"
          color="$color"
        >
          {t('mweb.account.profileComplete', { vars: { percent } })}
        </Text>
        {percent < 100 && onFinish ? (
          <Text
            testID="profile-completion-finish"
            role="button"
            tabIndex={0}
            hitSlop={12}
            onPress={onFinish}
            pressStyle={PRESS_STYLE.control}
            fontSize={13}
            fontWeight="700"
            color="$accent"
          >
            {t('mweb.account.finishProfile')}
          </Text>
        ) : null}
      </XStack>
      <YStack
        height={6}
        borderRadius={999}
        backgroundColor="$soft"
        role="progressbar"
        aria-label={t('mweb.account.profileCompletion')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        overflow="hidden"
      >
        <YStack height={6} borderRadius={999} backgroundColor="$primary" width={`${percent}%`} />
      </YStack>
    </YStack>
  );
}
