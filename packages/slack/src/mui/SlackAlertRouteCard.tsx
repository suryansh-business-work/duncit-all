import { Alert, Card, CardContent, Divider, LinearProgress, Snackbar, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { slackAlertEventsOf, type SlackAlertEvent, type SlackAlertPortal } from '../alerts';
import { SlackAlertEventRow } from './SlackAlertEventRow';
import { useSlackAlertRoutes } from './useSlackAlertRoutes';
import { useTranslation } from './useTranslation';

export interface SlackAlertRouteCardProps {
  portal: SlackAlertPortal;
  /** Show only these events (e.g. one queue's settings page). Default: all of the portal's. */
  events?: readonly SlackAlertEvent[];
  /** False shows the settings without letting them change. The server enforces it either way. */
  canEdit?: boolean;
  /** Card heading. Default: "Slack alerts". */
  title?: string;
}

/**
 * Pick the Slack channel each event of a console is posted to.
 *
 * Slack is a notification, never the store of record: every record is saved in
 * the portal first, and the subtitle keeps saying so, so nobody reads "Off" as
 * "stop taking SOS alerts".
 */
export function SlackAlertRouteCard({ portal, events, canEdit = true, title }: Readonly<SlackAlertRouteCardProps>) {
  const { t } = useTranslation();
  const list = events ?? slackAlertEventsOf(portal);
  const state = useSlackAlertRoutes(portal, list);
  const { settings } = state;
  const dirty = state.form.formState.isDirty;

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
              {title ?? t('slackAlerts.title')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('slackAlerts.subtitle')}
            </Typography>
          </Stack>

          {state.loading && <LinearProgress aria-label={t('slackAlerts.title')} />}
          {state.error && <Alert severity="error">{state.error.message}</Alert>}
          {settings?.slack_configured === false && <Alert severity="warning">{t('slackAlerts.notConfigured')}</Alert>}
          {settings?.error && (
            <Alert severity="warning">{t('slackAlerts.unreachable', { vars: { error: settings.error } })}</Alert>
          )}
          {!canEdit && <Alert severity="info">{t('slackAlerts.readOnly')}</Alert>}

          {settings && (
            <form onSubmit={state.submit} noValidate>
              <Stack divider={<Divider flexItem />}>
                {list.map((event) => (
                  <SlackAlertEventRow
                    key={event}
                    event={event}
                    control={state.form.control}
                    channels={settings.channels}
                    route={settings.routes.find((r) => r.event === event)}
                    canEdit={canEdit}
                    testing={state.testing}
                    onTest={state.test}
                  />
                ))}
              </Stack>
              {state.saveError && <Alert severity="error" sx={{ mt: 2 }}>{state.saveError.message}</Alert>}
              {state.testError && <Alert severity="error" sx={{ mt: 2 }}>{state.testError.message}</Alert>}
              {canEdit && (
                <DuncitButton
                  type="submit"
                  variant="contained"
                  disabled={!dirty || state.saving}
                  sx={{ mt: 2, fontWeight: 700 }}
                >
                  {state.saving ? t('slackAlerts.saving') : t('slackAlerts.save')}
                </DuncitButton>
              )}
            </form>
          )}
        </Stack>
      </CardContent>
      <Snackbar
        open={state.notice !== ''}
        autoHideDuration={4000}
        onClose={state.clearNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" variant="filled" onClose={state.clearNotice}>
          {state.notice}
        </Alert>
      </Snackbar>
    </Card>
  );
}
