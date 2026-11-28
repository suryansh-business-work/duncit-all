import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { hrPayrollEventKey } from '@duncit/utils';
import { HR_PAYROLL_RUN_HISTORY } from '../queries';

/** What happened to the run, newest first: who did it, when, and the note they left. */
export default function RunHistory({ runId }: Readonly<{ runId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(HR_PAYROLL_RUN_HISTORY, { variables: { id: runId }, fetchPolicy: 'cache-and-network' });
  const events = data?.hrPayrollRunHistory ?? [];
  return (
    <SectionCard title={t('hrOps.payroll.history.title')}>
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('hrOps.common.loadFailed')}>
        {events.length === 0 ? (
          <Typography variant="body2">{t('hrOps.payroll.history.empty')}</Typography>
        ) : (
          <List dense disablePadding aria-label={t('hrOps.payroll.history.title')}>
            {events.map((event) => {
              // An action this build has no label for yet is shown as the server names it.
              const key = hrPayrollEventKey(event.action);
              const who = event.created_at ? t('hrOps.payroll.history.byAt', { vars: { name: event.actor, when: formatDateTime(event.created_at) } }) : event.actor;
              return (
                <ListItem key={event.id} disableGutters divider>
                  <ListItemText
                    primary={key === null ? event.action : t(key)}
                    secondary={
                      <>
                        {who}
                        {event.note && <Typography component="span" variant="body2" sx={{ display: 'block', whiteSpace: 'pre-wrap' }}>{event.note}</Typography>}
                      </>
                    }
                  />
                </ListItem>
              );
            })}
          </List>
        )}
      </QueryGuard>
    </SectionCard>
  );
}
