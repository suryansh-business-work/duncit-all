import { Text, YStack } from 'tamagui';

import type { SettledQueryState } from '@/hooks/useSettledQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { OfferPayoutView } from './OfferPayoutView';

/** What a payout preview answers: whether the terms work, why not, and the reader's own payout. */
interface PayoutAnswer {
  ok: boolean;
  message?: string | null;
  payout?: Parameters<typeof OfferPayoutView>[0]['payout'];
}

/** The server refused these terms (e.g. the host would earn nothing at the minimum). */
export const payoutRefused = (
  state: Readonly<SettledQueryState<PayoutAnswer>> | null | undefined,
) => state?.result?.ok === false;

interface Props {
  /** The live payout request (`useSettledQuery`); null/undefined while none is asked. */
  state: Readonly<SettledQueryState<PayoutAnswer>> | null | undefined;
  testID: string;
}

/**
 * A live payout preview as the reader sees it: the server's refusal (with its
 * reason) or a failed request in the danger colour, and the reader's own
 * payout — working it out while the answer is on its way. Nothing while no
 * payout is asked. mWeb twin: OfferPayoutAnswer.
 */
export function OfferPayoutAnswer({ state, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!state) return null;
  const refusal = payoutRefused(state)
    ? state.result?.message || t('availability.offers.failed')
    : null;
  const problem = refusal ?? state.error;

  return (
    <YStack gap={8}>
      {problem ? (
        <Text testID={`${testID}-problem`} role="alert" fontSize={13} color="$danger">
          {problem}
        </Text>
      ) : null}
      <OfferPayoutView payout={state.result?.payout} loading={state.isLoading} testID={testID} />
    </YStack>
  );
}
