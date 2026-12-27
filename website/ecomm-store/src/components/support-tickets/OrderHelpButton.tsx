import { useId, useState } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import { DuncitButton } from '@duncit/buttons';

import type { StoreOrder } from '../../graphql/orders';
import { useStoreT } from '../../i18n';
import { SupportTicketForm } from '../../pages/info/support-ticket-form';

/** "Get help" with one order: the ticket form in a dialog, already about that order. */
export function OrderHelpButton({ order, orderKey }: Readonly<{ order: StoreOrder; orderKey?: string }>) {
  const { t } = useStoreT();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <DuncitButton
        variant="outlined"
        startIcon={<SupportAgentRoundedIcon />}
        aria-label={t('ecommStore.support.helpWith', { vars: { orderNo: order.order_no } })}
        onClick={() => setOpen(true)}
      >
        {t('ecommStore.support.help')}
      </DuncitButton>
      {open ? (
        <Dialog open onClose={close} aria-labelledby={titleId} fullWidth maxWidth="sm" scroll="body">
          <DialogTitle id={titleId}>{t('ecommStore.support.helpWith', { vars: { orderNo: order.order_no } })}</DialogTitle>
          <DialogContent>
            <SupportTicketForm order={order} orderKey={orderKey} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <DuncitButton onClick={close}>{t('ecommStore.common.close')}</DuncitButton>
          </DialogActions>
        </Dialog>
      ) : null}
    </>
  );
}
