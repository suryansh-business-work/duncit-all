import { XStack } from 'tamagui';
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

/** What the brand can do next with a return — only the steps its status allows. */
export function ReturnActionButtons({ row, busy, onDecide, onRefund, onStep }: Readonly<Props>) {
  const { t } = useTranslation();
  const { status } = row;
  const awaitingGoods = status === 'APPROVED' || status === 'PICKUP_SCHEDULED';
  const stepButton = (step: ReturnStep, label: string, testID: string) => (
    <DuncitButton
      label={label}
      size="sm"
      variant="outline"
      loading={busy === step}
      disabled={!!busy && busy !== step}
      testID={testID}
      onPress={() => onStep(step)}
    />
  );
  return (
    <XStack gap={8} flexWrap="wrap">
      {status === 'REQUESTED' ? (
        <>
          <DuncitButton
            label={t('partners.returns.approve')}
            size="sm"
            testID="return-approve"
            onPress={() => onDecide('approve')}
          />
          <DuncitButton
            label={t('partners.returns.reject')}
            size="sm"
            variant="outline"
            tone="danger"
            testID="return-reject"
            onPress={() => onDecide('reject')}
          />
        </>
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
          size="sm"
          testID="return-refund"
          onPress={onRefund}
        />
      ) : null}
      {row.refund.status === 'FAILED'
        ? stepButton('retryRefund', t('partners.returns.retryRefund'), 'return-retry-refund')
        : null}
    </XStack>
  );
}
