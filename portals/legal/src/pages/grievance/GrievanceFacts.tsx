import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { GrievanceTicket } from '../../graphql/grievance';
import GrievanceFactRow from './GrievanceFactRow';

interface Props {
  ticket: GrievanceTicket;
  formatDateTime: (value: Date) => string;
}

/** Who complained, and where the grievance stands against its time limits. */
export default function GrievanceFacts({ ticket, formatDateTime }: Readonly<Props>) {
  const { t } = useTranslation();
  const when = (value: string) => formatDateTime(new Date(value));
  return (
    <Stack spacing={1}>
      <GrievanceFactRow label={t('shell.common.name')} value={ticket.name} />
      <GrievanceFactRow label={t('shell.common.email')} value={ticket.email} />
      <GrievanceFactRow label={t('shell.common.phone')} value={ticket.phone} />
      <GrievanceFactRow label={t('legal.grievance.address')} value={ticket.address} />
      <GrievanceFactRow
        label={t('legal.grievance.colSupportTicket')}
        value={ticket.support_ticket_ref || t('legal.grievance.noSupportTicket')}
      />
      <GrievanceFactRow label={t('legal.grievance.colReceived')} value={when(ticket.created_at)} />
      <GrievanceFactRow
        label={t('legal.grievance.acknowledged')}
        value={ticket.acknowledged_at ? when(ticket.acknowledged_at) : t('legal.grievance.notAcknowledged')}
      />
      <GrievanceFactRow label={t('legal.grievance.decideBy')} value={when(ticket.redress_due_at)} />
      {ticket.resolved_at && (
        <GrievanceFactRow label={t('legal.grievance.closed')} value={when(ticket.resolved_at)} />
      )}
      {ticket.handled_by_name && (
        <GrievanceFactRow label={t('legal.grievance.handledBy')} value={ticket.handled_by_name} />
      )}
    </Stack>
  );
}
