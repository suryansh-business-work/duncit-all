import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { ReturnDecision } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import type { BrandReturn } from './queries';
import type { ReturnStep } from './useBrandReturns';

interface Props {
  row: BrandReturn;
  busy: ReturnDecision | ReturnStep | null;
  onDecide: (decision: ReturnDecision) => void;
  onRefund: () => void;
  onStep: (step: ReturnStep) => void;
}

/** Whether the return has a next step at all — no empty footer under a closed one. */
export const hasReturnActions = (row: Readonly<BrandReturn>) =>
  ['REQUESTED', 'APPROVED', 'PICKUP_SCHEDULED', 'RECEIVED'].includes(row.status) || row.refund.status === 'FAILED';

/** The next steps a return allows, by its status. Native twin: ReturnActionButtons. */
export default function ReturnActionButtons({ row, busy, onDecide, onRefund, onStep }: Readonly<Props>) {
  const { t } = useTranslation();
  const { status } = row;
  const awaitingGoods = status === 'APPROVED' || status === 'PICKUP_SCHEDULED';
  const stepButton = (step: ReturnStep, label: string, testId: string) => (
    <DuncitButton variant="outlined" fullWidth loading={busy === step} disabled={!!busy && busy !== step} onClick={() => onStep(step)} data-testid={testId}>
      {label}
    </DuncitButton>
  );
  return (
    <Stack spacing={1} sx={{ width: '100%' }}>
      {status === 'REQUESTED' && (
        <Stack direction="row" spacing={1.5}>
          <DuncitButton variant="contained" color="error" fullWidth onClick={() => onDecide('reject')} data-testid="return-reject">
            {t('partners.returns.reject')}
          </DuncitButton>
          <DuncitButton variant="contained" fullWidth onClick={() => onDecide('approve')} data-testid="return-approve">
            {t('partners.returns.approve')}
          </DuncitButton>
        </Stack>
      )}
      {status === 'APPROVED' && row.pickup.last_error && stepButton('retryPickup', t('partners.returns.retryPickup'), 'return-retry-pickup')}
      {awaitingGoods && stepButton('received', t('partners.returns.markReceived'), 'return-received')}
      {status === 'RECEIVED' && (
        <DuncitButton variant="contained" fullWidth onClick={onRefund} data-testid="return-refund">
          {t('partners.returns.refundBuyer')}
        </DuncitButton>
      )}
      {row.refund.status === 'FAILED' && stepButton('retryRefund', t('partners.returns.retryRefund'), 'return-retry-refund')}
    </Stack>
  );
}
