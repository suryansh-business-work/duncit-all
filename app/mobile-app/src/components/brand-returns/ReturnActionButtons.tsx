import { XStack, YStack } from 'tamagui';
import type { ReturnDecision } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import type { BrandReturn, ReturnStep } from '@/hooks/useBrandReturns';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  row: BrandReturn;
  busy: ReturnDecision | ReturnStep | null;
  /** Approve / Reject — opens the note first. */
  onDecide: (decision: ReturnDecision) => void;
  /** Refund — asks for confirmation first. */
  onRefund: () => void;
  /** A one-tap step. */
  onStep: (step: ReturnStep) => void;
}

/** Whether the return has a next step at all — no empty footer under a closed one. */
export const hasReturnActions = (row: Readonly<BrandReturn>) =>
  ['REQUESTED', 'APPROVED', 'PICKUP_SCHEDULED', 'RECEIVED'].includes(row.status) ||
  row.refund.status === 'FAILED';

/** What the brand can do next with a return — only the steps its status allows. */
export function ReturnActionButtons({ row, busy, onDecide, onRefund, onStep }: Readonly<Props>) {
  const { t } = useTranslation();
  const { status } = row;
  const awaitingGoods = status === 'APPROVED' || status === 'PICKUP_SCHEDULED';
  const stepButton = (step: ReturnStep, label: string, testID: string) => (
    <DuncitButton
      label={label}
      variant="soft"
      fullWidth
      loading={busy === step}
      disabled={!!busy && busy !== step}
      testID={testID}
      onPress={() => onStep(step)}
    />
  );
  return (
    <YStack gap={8}>
      {status === 'REQUESTED' ? (
        <XStack gap={12}>
          <YStack flex={1}>
            <DuncitButton
              label={t('partners.returns.reject')}
              tone="danger"
              fullWidth
              testID="return-reject"
              onPress={() => onDecide('reject')}
            />
          </YStack>
          <YStack flex={1}>
            <DuncitButton
              label={t('partners.returns.approve')}
              fullWidth
              testID="return-approve"
              onPress={() => onDecide('approve')}
            />
          </YStack>
        </XStack>
      ) : null}
      {status === 'APPROVED' && row.pickup.last_error
        ? stepButton('retryPickup', t('partners.returns.retryPickup'), 'return-retry-pickup')
        : null}
      {awaitingGoods
        ? stepButton('received', t('partners.returns.markReceived'), 'return-received')
        : null}
      {status === 'RECEIVED' ? (
        <DuncitButton
          label={t('partners.returns.refundBuyer')}
          fullWidth
          testID="return-refund"
          onPress={onRefund}
        />
      ) : null}
      {row.refund.status === 'FAILED'
        ? stepButton('retryRefund', t('partners.returns.retryRefund'), 'return-retry-refund')
        : null}
    </YStack>
  );
}
