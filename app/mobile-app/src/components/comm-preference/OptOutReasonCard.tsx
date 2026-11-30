import { Text, XStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { OPT_OUT_REASONS, optOutReasonLabels } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { OptOutReasonState } from '@/hooks/useOptOutReason';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

/**
 * "Why are you stopping these?" — shown under an opt-out that is already saved.
 * One tap answers it; Skip puts it away. mWeb twin:
 * components/opt-out-reason/OptOutReasonCard.
 */
export function OptOutReasonCard({ state }: Readonly<{ state: OptOutReasonState }>) {
  const { t } = useTranslation();
  if (state.step === 'hidden') return null;
  if (state.step === 'thanked') {
    return (
      <Text testID="opt-out-reason-thanks" role="status" fontSize={14} color="$success">
        {t('mailPreference.reason.thanks')}
      </Text>
    );
  }
  const labels = optOutReasonLabels(t);
  return (
    <SurfaceCard testID="opt-out-reason">
      <Text role="heading" fontSize={17} fontWeight="600" color="$color">
        {t('mailPreference.reason.title')}
      </Text>
      <Text fontSize={14} color="$muted" paddingTop={4}>
        {t('mailPreference.reason.hint')}
      </Text>
      {state.failed ? (
        <Text
          testID="opt-out-reason-failed"
          role="alert"
          fontSize={12.5}
          color="$danger"
          paddingTop={8}
        >
          {t('mailPreference.saveFailed')}
        </Text>
      ) : null}
      <XStack flexWrap="wrap" gap={8} paddingTop={12}>
        {OPT_OUT_REASONS.map((reason) => (
          <XStack
            key={reason}
            testID={`opt-out-reason-${reason}`}
            role="button"
            aria-label={labels[reason]}
            aria-disabled={state.busy}
            tabIndex={0}
            height={44}
            paddingHorizontal={14}
            alignItems="center"
            borderRadius={999}
            backgroundColor="$soft"
            opacity={state.busy ? 0.5 : 1}
            pressStyle={PRESS_STYLE.control}
            onPress={state.busy ? undefined : () => fireAndForget(state.pick(reason))}
          >
            <Text fontSize={14} color="$color">
              {labels[reason]}
            </Text>
          </XStack>
        ))}
      </XStack>
      <XStack
        testID="opt-out-reason-skip"
        role="button"
        aria-label={t('mailPreference.reason.skip')}
        aria-disabled={state.busy}
        opacity={state.busy ? 0.5 : 1}
        tabIndex={0}
        alignSelf="flex-start"
        height={44}
        marginTop={4}
        alignItems="center"
        pressStyle={PRESS_STYLE.control}
        onPress={state.busy ? undefined : state.skip}
      >
        <Text fontSize={14} fontWeight="600" color="$accent">
          {t('mailPreference.reason.skip')}
        </Text>
      </XStack>
    </SurfaceCard>
  );
}
