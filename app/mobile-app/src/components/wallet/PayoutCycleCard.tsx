import { useState } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import {
  DEFAULT_PAYOUT_CYCLE,
  PAYOUT_CYCLE_LABEL_KEYS,
  PAYOUT_CYCLES,
  payoutCycleArg,
  type PayoutCycle,
} from '@duncit/forms/schemas';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { SetMyPayoutCycleDocument } from '@/graphql/wallet';
import type { PayoutMode } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

type Choice = PayoutCycle | typeof DEFAULT_PAYOUT_CYCLE;
const CHOICES: Choice[] = [DEFAULT_PAYOUT_CYCLE, ...PAYOUT_CYCLES];

interface Props {
  /** The person's own choice; null = Duncit's default. */
  choice: PayoutCycle | null | undefined;
  /** Duncit's default cycle for this person's role. */
  fallback: PayoutCycle;
  onSaved: () => void;
}

/**
 * When the person's withdrawal requests fall due: their own cycle or Duncit's
 * default. It dates requests only; Finance still approves each one. Same choices as mWeb.
 */
export function PayoutCycleCard({ choice, fallback, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const current: Choice = choice ?? DEFAULT_PAYOUT_CYCLE;
  const labelOf = (c: Choice) =>
    c === DEFAULT_PAYOUT_CYCLE
      ? t('withdraw.cycle.default', { vars: { cycle: t(PAYOUT_CYCLE_LABEL_KEYS[fallback]) } })
      : t(PAYOUT_CYCLE_LABEL_KEYS[c]);

  const pick = async (c: Choice) => {
    setBusy(true);
    setNotice(null);
    try {
      await graphqlRequest(
        SetMyPayoutCycleDocument,
        { mode: payoutCycleArg(c) as PayoutMode | null },
        { auth: true },
      );
      setNotice({ ok: true, text: t('withdraw.cycle.saved') });
      onSaved();
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error && error.message ? error.message : t('withdraw.cycle.failed'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SurfaceCard gap={10} padding={20} testID="wallet-payout-cycle">
      <Text role="heading" fontSize={15} fontWeight="600" color="$color">
        {t('withdraw.cycle.title')}
      </Text>
      <Text fontSize={12.5} color="$muted">
        {t('withdraw.cycle.hint')}
      </Text>
      <YStack gap={8} role="radiogroup" aria-label={t('withdraw.cycle.label')}>
        {CHOICES.map((c) => (
          <XStack
            key={c}
            testID={`payout-cycle-${c}`}
            role="radio"
            aria-label={labelOf(c)}
            aria-checked={current === c}
            aria-disabled={busy}
            tabIndex={0}
            onPress={busy || current === c ? undefined : () => fireAndForget(pick(c))}
            minHeight={44}
            alignItems="center"
            paddingHorizontal={14}
            borderRadius={14}
            borderWidth={1}
            borderColor={current === c ? '$primary' : '$borderColor'}
            backgroundColor={current === c ? '$soft' : 'transparent'}
            pressStyle={PRESS_STYLE.control}
          >
            <Text fontSize={13.5} color="$color">
              {labelOf(c)}
            </Text>
          </XStack>
        ))}
      </YStack>
      {busy ? (
        <Spinner
          testID="payout-cycle-saving"
          color="$primary"
          aria-label={t('mweb.a11y.loading')}
        />
      ) : null}
      {notice ? (
        <Text
          testID="payout-cycle-notice"
          role={notice.ok ? undefined : 'alert'}
          fontSize={12.5}
          color={notice.ok ? '$muted' : '$danger'}
        >
          {notice.text}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
