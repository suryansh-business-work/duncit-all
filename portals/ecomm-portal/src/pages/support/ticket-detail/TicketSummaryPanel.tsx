import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Link, Stack } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { EM_DASH } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import BuyerCell from '../../../components/BuyerCell';
import InfoRows from '../../../components/InfoRows';
import { codeLabel, TICKET_CATEGORY_KEYS } from '../../../lib/status';
import type { StoreTicket } from '../queries';

/** Who is asking, and about which order. */
export default function TicketSummaryPanel({ ticket }: Readonly<{ ticket: StoreTicket }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const order: ReactNode = ticket.order_id ? (
    <Link component={RouterLink} to={`/orders/${ticket.order_id}`}>
      {ticket.order_no}
    </Link>
  ) : (
    ticket.order_no || EM_DASH
  );
  return (
    <SectionCard title={t('ecommPortal.support.details')}>
      <Stack spacing={1.5}>
        <BuyerCell name={ticket.name} email={ticket.email} guest={ticket.is_guest} />
        <InfoRows
          lines={[
            { key: 'phone', label: t('shell.common.phone'), value: ticket.phone || EM_DASH },
            { key: 'order', label: t('shell.common.order'), value: order },
            { key: 'category', label: t('ecommPortal.support.category'), value: codeLabel(TICKET_CATEGORY_KEYS, ticket.category, t) },
            { key: 'lastActivity', label: t('ecommPortal.support.lastActivity'), value: formatDateTime(ticket.last_message_at) },
          ]}
        />
        {ticket.order_id && !ticket.order_verified && <Alert severity="warning">{t('ecommPortal.support.orderUnproved')}</Alert>}
      </Stack>
    </SectionCard>
  );
}
