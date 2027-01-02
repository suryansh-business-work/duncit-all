import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';

interface AnswerProps {
  testID: string;
  label: string;
  primary?: boolean;
  busy: boolean;
  onPress: () => void;
}

function AnswerButton({ testID, label, primary = false, busy, onPress }: Readonly<AnswerProps>) {
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={busy}
      disabled={busy}
      onPress={onPress}
      flex={1}
      height={44}
      alignItems="center"
      justifyContent="center"
      borderRadius={999}
      backgroundColor={primary ? '$primary' : '$soft'}
      pressStyle={PRESS_STYLE.control}
    >
      <Text fontSize={15} fontWeight="600" color={primary ? '$onPrimary' : '$color'}>
        {label}
      </Text>
    </XStack>
  );
}

interface Props {
  busy: boolean;
  onAnswer: (accept: boolean) => Promise<void>;
}

/** An open ask to follow the viewer, on its own card above the profile.
 * Answering here and in the inbox act on the same FollowRequest. mWeb twin:
 * public-profile-page/ProfileFollowRequest. */
export function ProfileFollowRequest({ busy, onAnswer }: Readonly<Props>) {
  const { t } = useTranslation();
  const answer = (accept: boolean) => () => {
    onAnswer(accept).catch(() => undefined);
  };
  return (
    <SurfaceCard testID="public-profile-inbound-request" gap={12} opacity={busy ? 0.6 : 1}>
      <Text fontSize={14} fontWeight="600" color="$color">
        {t('mweb.follow.wantsToFollowYou')}
      </Text>
      <XStack gap={8}>
        <AnswerButton
          testID="follow-request-deny"
          label={t('mweb.follow.reject')}
          busy={busy}
          onPress={answer(false)}
        />
        <AnswerButton
          testID="follow-request-accept"
          label={t('mweb.follow.accept')}
          primary
          busy={busy}
          onPress={answer(true)}
        />
      </XStack>
    </SurfaceCard>
  );
}
