import { useState } from 'react';
import { Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RefundForm } from '../forms/refund';
import { ReasonForm, type ReasonValues } from '../forms/reason';
import type { PosOrder, PosRefund } from '../pos.types';
import { softButtonSx } from '../../common/phone';
import ApprovalDialog from '../shared/ApprovalDialog';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';
import PosDialog from '../shared/PosDialog';
import { refundablePaise, refundMethods, useRefunds } from './useRefunds';

interface Props {
  venueId: string;
  order: PosOrder;
  symbol: string;
  onStale: () => void;
}

const STATUS_COLOR = { PENDING: 'warning', PROCESSING: 'info', PROCESSED: 'success', REJECTED: 'default', FAILED: 'error' } as const;

/** A paid bill's refunds: each with its state, the waiting ones with Approve / Turn down, and the way to ask for one. */
export default function RefundSection({ venueId, order, symbol, onStale }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const refunds = useRefunds(order, onStale);
  const [asking, setAsking] = useState(false);
  const [rejecting, setRejecting] = useState<PosRefund | null>(null);
  const max = refundablePaise(order);
  const ask = async (values: Parameters<typeof refunds.request>[0]) => {
    if (await refunds.request(values)) setAsking(false);
  };
  const turnDown = async (values: ReasonValues) => {
    if (rejecting && (await refunds.reject(rejecting, values.reason.trim()))) setRejecting(null);
  };

  return (
    <Stack spacing={1} data-testid="pos-refunds">
      {order.refunds.length > 0 ? (
        <>
          <Typography variant="subtitle2" component="h3">
            {t('venueSmartWebPos.refund.listTitle')}
          </Typography>
          <List dense disablePadding>
            {order.refunds.map((refund) => (
              <ListItem key={refund.id} disableGutters data-testid={`pos-refund-${refund.id}`}>
                <ListItemText primary={showPaise(refund.amount_paise, symbol)} secondary={[t(`venueSmartWebPos.refund.${refund.method}`), refund.reason].join(' · ')} />
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <Chip size="small" color={STATUS_COLOR[refund.status]} label={t(`venueSmartWebPos.refund.${refund.status}`)} />
                  {refund.status === 'PENDING' ? (
                    <>
                      <DuncitButton size="small" disabled={refunds.busy} onClick={() => refunds.approve(refund)} data-testid={`pos-refund-approve-${refund.id}`}>
                        {t('venueSmartWebPos.refund.approve')}
                      </DuncitButton>
                      <DuncitButton size="small" color="inherit" disabled={refunds.busy} onClick={() => setRejecting(refund)} data-testid={`pos-refund-reject-${refund.id}`}>
                        {t('venueSmartWebPos.refund.reject')}
                      </DuncitButton>
                    </>
                  ) : null}
                </Stack>
              </ListItem>
            ))}
          </List>
        </>
      ) : null}
      {max > 0 ? (
        <DuncitButton variant="outlined" onClick={() => setAsking(true)} disabled={refunds.busy} sx={softButtonSx} data-testid="pos-refund-open">
          {t('venueSmartWebPos.refund.button')}
        </DuncitButton>
      ) : null}
      <PosDialog open={asking} title={t('venueSmartWebPos.refund.title', { vars: { no: order.order_no } })} onClose={() => setAsking(false)} testId="refund-dialog">
        <RefundForm maxPaise={max} methods={refundMethods(order)} symbol={symbol} onSubmit={ask} onCancel={() => setAsking(false)} />
      </PosDialog>
      <PosDialog open={rejecting !== null} title={t('venueSmartWebPos.refund.rejectTitle')} onClose={() => setRejecting(null)} testId="refund-reject-dialog">
        <ReasonForm body={t('venueSmartWebPos.refund.rejectTitle')} submitLabel={t('venueSmartWebPos.refund.reject')} testId="refund-reject" danger onSubmit={turnDown} onCancel={() => setRejecting(null)} />
      </PosDialog>
      <ApprovalDialog venueId={venueId} approval={refunds.approval} />
    </Stack>
  );
}
