import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { runAction } from '../../../lib/actions';
import type { TicketStatus } from '../../../lib/status';
import { SET_TICKET_STATUS, type StoreTicket } from '../queries';

/** The steps offered from each status, the likely one first. PENDING is set by replying. */
const STEPS: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ['RESOLVED', 'CLOSED'],
  PENDING: ['RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'OPEN'],
  CLOSED: ['OPEN'],
};

const STEP_KEYS: Record<TicketStatus, string> = {
  OPEN: 'ecommPortal.support.reopen',
  PENDING: 'ecommPortal.ticketStatus.pending',
  RESOLVED: 'ecommPortal.support.resolve',
  CLOSED: 'ecommPortal.support.close',
};

/** Settle a ticket, or take it back up. */
export default function TicketStatusPanel({ ticket }: Readonly<{ ticket: StoreTicket }>) {
  const { t } = useTranslation();
  const [setStatus, { loading }] = useMutation(SET_TICKET_STATUS);
  const move = (status: TicketStatus) =>
    runAction(() => setStatus({ variables: { id: ticket.id, status } }), t('ecommPortal.support.statusSaved'));
  return (
    <SectionCard title={t('ecommPortal.support.nextStep')}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {STEPS[ticket.status].map((status, index) => (
            <DuncitButton key={status} size="small" variant={index === 0 ? 'contained' : 'outlined'} disabled={loading} onClick={() => move(status)}>
              {t(STEP_KEYS[status])}
            </DuncitButton>
          ))}
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('ecommPortal.support.nextStepHint')}
        </Typography>
      </Stack>
    </SectionCard>
  );
}
