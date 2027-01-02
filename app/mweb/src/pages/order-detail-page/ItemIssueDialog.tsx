import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Dialog, DialogTitle } from '@mui/material';
import {
  parseApiError,
  toOrderItemTicketInput,
  type OrderItemIssueFormValues,
  type ReportableLine,
} from '@duncit/utils';
import OrderItemIssueForm from '../../forms/order-item-issue';
import { DIALOG_TITLE_SX } from '../../components/dialog-styles';
import { notify } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';
import { CREATE_ORDER_ITEM_TICKET } from './itemIssue.queries';

interface Props {
  orderId: string;
  orderNo: string;
  /** The line being reported. */
  line: ReportableLine;
  onClose: () => void;
}

/** Report one item of an order; the new ticket opens so its replies can be followed. */
export default function ItemIssueDialog({ orderId, orderNo, line, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [create, { loading }] = useMutation(CREATE_ORDER_ITEM_TICKET);
  const name = line.variant_label ? `${line.name} — ${line.variant_label}` : line.name;

  const close = () => {
    if (!loading) onClose();
  };

  const submit = async (values: OrderItemIssueFormValues) => {
    setError(null);
    try {
      const { data } = await create({ variables: { input: toOrderItemTicketInput(orderId, line, values) } });
      if (!data) throw new Error(t('mweb.itemIssue.submitFailed'));
      notify(t('mweb.itemIssue.sent'), 'success');
      navigate(`/tickets/${data.createOrderItemTicket.id}`);
    } catch (e) {
      setError(parseApiError(e, t('mweb.itemIssue.submitFailed')));
    }
  };

  return (
    <Dialog open onClose={close} fullWidth maxWidth="xs" aria-labelledby="item-issue-title" data-testid="item-issue-dialog">
      <DialogTitle id="item-issue-title" sx={DIALOG_TITLE_SX}>
        {t('mweb.itemIssue.title')}
      </DialogTitle>
      <OrderItemIssueForm
        itemLine={t('mweb.itemIssue.itemLine', { vars: { name, orderNo } })}
        busy={loading}
        errorMessage={error}
        onCancel={close}
        onSubmit={submit}
      />
    </Dialog>
  );
}
