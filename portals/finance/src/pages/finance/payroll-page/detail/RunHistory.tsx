import { useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, List, ListItem, ListItemText, Paper, Typography } from '@mui/material';
import { hrPayrollEventKey, parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { FINANCE_PAYROLL_HISTORY, type PayrollEventRow } from '../queries';

interface HistoryData {
  hrPayrollRunHistory: PayrollEventRow[];
}

/** A step in the shared HR words; one this console does not know yet reads as the server names it rather than vanishing. */
function eventLabel(t: (key: string) => string, action: string): string {
  const key = hrPayrollEventKey(action);
  return key ? t(key) : action;
}

function HistoryBody({ runId }: Readonly<{ runId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, error } = useQuery<HistoryData>(FINANCE_PAYROLL_HISTORY, { variables: { id: runId }, fetchPolicy: 'cache-and-network' });
  const events = data?.hrPayrollRunHistory;

  if (error) return <Alert severity="error">{t('financePayroll.history.error', { vars: { message: parseApiError(error) } })}</Alert>;
  if (!events) return <CircularProgress size={24} aria-label={t('financePayroll.history.loading')} />;
  if (events.length === 0) return <Typography variant="body2">{t('financePayroll.history.empty')}</Typography>;
  return (
    <List dense disablePadding>
      {events.map((event) => (
        <ListItem key={event.id} disableGutters divider>
          <ListItemText
            primary={t('financePayroll.history.entry', { vars: { action: eventLabel(t, event.action), actor: event.actor } })}
            secondary={[formatDateTime(event.created_at), event.note].filter(Boolean).join(' · ')}
          />
        </ListItem>
      ))}
    </List>
  );
}

/** What happened to the run, newest first — the server's append-only record. Re-mounted after every change here. */
export default function RunHistory({ runId }: Readonly<{ runId: string }>) {
  const { t } = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography component="h2" variant="h6" sx={{ mb: 1 }}>
        {t('financePayroll.history.title')}
      </Typography>
      <HistoryBody runId={runId} />
    </Paper>
  );
}
