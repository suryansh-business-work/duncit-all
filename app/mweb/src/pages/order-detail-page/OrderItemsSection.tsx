import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert } from '@mui/material';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import { DuncitButton } from '@duncit/buttons';
import { canReportItemIssue, openItemTicket, SUPPORT_FLAGS, type ReportableLine } from '@duncit/utils';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import ItemIssueDialog from './ItemIssueDialog';
import { MY_ORDER_ITEM_TICKETS } from './itemIssue.queries';
import OrderItemsCard from './OrderItemsCard';
import type { OrderDetail } from './queries';

/**
 * The order's items, each with "Report a problem" — or a way back to the ticket
 * still open for it. Native twin: components/order-detail/OrderItemsSection.
 */
export default function OrderItemsSection({ order }: Readonly<{ order: OrderDetail }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [reporting, setReporting] = useState<ReportableLine | null>(null);
  const { data, error } = useQuery(MY_ORDER_ITEM_TICKETS, {
    variables: { order_id: order.id },
    fetchPolicy: 'cache-and-network',
  });
  const ticketOpenOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  const canReport = ticketOpenOn && canReportItemIssue(order);
  const tickets = data?.myOrderItemTickets ?? [];

  const lineAction = (line: ReportableLine) => {
    const ticket = openItemTicket(tickets, line);
    if (ticket) {
      return (
        <DuncitButton size="small" onClick={() => navigate(`/tickets/${ticket.id}`)} data-testid={`item-ticket-${line.product_id}`}>
          {t('mweb.itemIssue.viewTicket', { vars: { ticketNo: ticket.ticket_no } })}
        </DuncitButton>
      );
    }
    if (!canReport) return null;
    return (
      <DuncitButton
        size="small"
        startIcon={<ReportProblemOutlinedIcon />}
        aria-label={t('mweb.itemIssue.reportItem', { vars: { name: line.name } })}
        onClick={() => setReporting(line)}
        data-testid={`item-report-${line.product_id}`}
      >
        {t('mweb.itemIssue.report')}
      </DuncitButton>
    );
  };

  return (
    <>
      {error && <Alert severity="warning">{t('mweb.itemIssue.loadFailed')}</Alert>}
      <OrderItemsCard order={order} lineAction={lineAction} />
      {reporting && (
        <ItemIssueDialog orderId={order.id} orderNo={order.order_no} line={reporting} onClose={() => setReporting(null)} />
      )}
    </>
  );
}
