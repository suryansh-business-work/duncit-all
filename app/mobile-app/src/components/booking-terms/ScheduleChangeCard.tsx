import { useState } from 'react';
import { scheduleChangeAnswered, scheduleChangeCopy } from '@duncit/i18n';
import type { PodScheduleChange } from '@duncit/utils';
import { Text, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { AIRY_SPACE } from '@/components/ui-standard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useScheduleChange } from '@/hooks/useScheduleChange';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney } from '@/utils/checkout-math';
import { toErrorMessage } from '@/utils/errors';

interface Props {
  podId: string;
  /** The booking may be gone now: the screen reads itself again. */
  onAnswered: () => void;
}

const refundOf = (change: PodScheduleChange) =>
  change.refund_amount > 0 ? formatMoney(change.currency_symbol, change.refund_amount) : '';

/** A pod the guest paid for moved: keep the spot, or give it up for a full refund. Twin of mWeb's card. */
export function ScheduleChangeCard({ podId, onAnswered }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { change, answer } = useScheduleChange(podId);
  const [answered, setAnswered] = useState<PodScheduleChange | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  // A pod that moved again after the answer asks again.
  if (answered && (!change || change.id === answered.id)) {
    return (
      <YStack paddingHorizontal={AIRY_SPACE.gutter}>
        <SurfaceCard testID="schedule-change-answered">
          <Text role="status" fontSize={14} fontWeight="600" color="$color">
            {scheduleChangeAnswered(t, answered.decision, refundOf(answered))}
          </Text>
        </SurfaceCard>
      </YStack>
    );
  }
  if (!change) return null;

  const copy = scheduleChangeCopy(t, {
    previousWhen: change.previous_date_time ? formatDateTime(change.previous_date_time) : '',
    previousVenue: change.previous_venue_name,
    newWhen: formatDateTime(change.new_date_time),
    newVenue: change.new_venue_name,
    refund: refundOf(change),
  });
  const send = async (accept: boolean) => {
    setError('');
    setSending(true);
    try {
      setAnswered(await answer(change.id, accept));
      onAnswered();
    } catch (failure) {
      setError(toErrorMessage(failure));
    } finally {
      setSending(false);
      setConfirming(false);
    }
  };

  return (
    <YStack paddingHorizontal={AIRY_SPACE.gutter}>
      <SurfaceCard testID="schedule-change" gap={12}>
        <Text role="heading" fontSize={16} fontWeight="600" color="$color">
          {copy.title}
        </Text>
        <Text fontSize={13.5} color="$color">
          {copy.intro}
        </Text>
        {copy.plans.map((plan) => (
          <YStack key={plan.key} gap={1} testID={`schedule-change-${plan.key}`}>
            <Text fontSize={12} color="$muted">
              {plan.label}
            </Text>
            <Text fontSize={13.5} color="$color">
              {plan.value}
            </Text>
          </YStack>
        ))}
        <Text fontSize={13.5} color="$muted">
          {copy.silence}
        </Text>
        {error ? (
          <Text role="alert" fontSize={13.5} color="$danger" testID="schedule-change-error">
            {error}
          </Text>
        ) : null}
        <DuncitButton
          label={copy.keep}
          onPress={() => send(true)}
          disabled={sending}
          fullWidth
          testID="schedule-change-keep"
        />
        <DuncitButton
          label={copy.leave}
          onPress={() => setConfirming(true)}
          variant="outline"
          tone="danger"
          disabled={sending}
          fullWidth
          testID="schedule-change-leave"
        />
      </SurfaceCard>
      <ConfirmDialog
        open={confirming}
        title={copy.confirmTitle}
        message={copy.confirmBody}
        confirmLabel={copy.confirmYes}
        cancelLabel={copy.confirmNo}
        destructive
        busy={sending}
        onConfirm={() => send(false)}
        onCancel={() => setConfirming(false)}
        testID="schedule-change-confirm"
      />
    </YStack>
  );
}
