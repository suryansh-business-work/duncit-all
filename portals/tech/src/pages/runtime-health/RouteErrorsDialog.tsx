import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { RUNTIME_HEALTH_ROUTE_ERRORS, shortSha, type RuntimeHealthErrorSample, type RuntimeHealthRoute } from './queries';

interface Props {
  route: RuntimeHealthRoute | null;
  hours: number;
  onClose: () => void;
}

function Sample({ sample }: Readonly<{ sample: RuntimeHealthErrorSample }>) {
  const { t } = useTranslation();
  return (
    <Box component="li" sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider', listStyle: 'none' }}>
      <Typography variant="subtitle2">
        {sample.name ? t('tech.runtimeHealth.errorNamed', { vars: { name: sample.name, message: sample.message } }) : sample.message}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {sample.release
          ? t('tech.runtimeHealth.sampleWhenVersion', { vars: { when: formatDateTime(sample.createdAt), version: shortSha(sample.release) } })
          : formatDateTime(sample.createdAt)}
      </Typography>
      {sample.stack && (
        <Box component="pre" sx={{ m: 0, mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, overflowX: 'auto', typography: 'caption' }}>
          {sample.stack}
        </Box>
      )}
    </Box>
  );
}

/** The latest errors one page logged: message, first stack lines, version. Never who hit it. */
export default function RouteErrorsDialog({ route, hours, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ runtimeHealthRouteErrors: RuntimeHealthErrorSample[] }>(
    RUNTIME_HEALTH_ROUTE_ERRORS,
    { variables: { source: route?.source ?? '', page: route?.page ?? '', hours }, skip: !route },
  );
  const samples = data?.runtimeHealthRouteErrors ?? [];

  return (
    <Dialog open={!!route} onClose={onClose} fullWidth maxWidth="md" aria-labelledby="runtime-route-errors-title">
      <DialogTitle id="runtime-route-errors-title">
        {t('tech.runtimeHealth.routeErrorsTitle', { vars: { page: route?.page ?? '', app: route?.source ?? '' } })}
      </DialogTitle>
      <DialogContent dividers>
        {loading && (
          <Stack sx={{ alignItems: 'center', py: 4 }}>
            <CircularProgress aria-label={t('tech.runtimeHealth.loading')} />
          </Stack>
        )}
        {error && (
          <Alert severity="error" action={<Button onClick={() => void refetch()}>{t('tech.runtimeHealth.retry')}</Button>}>
            {t('tech.runtimeHealth.routeErrorsFailed')}
          </Alert>
        )}
        {!loading && !error && samples.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('tech.runtimeHealth.routeErrorsEmpty')}</Typography>
        )}
        {samples.length > 0 && (
          <Box component="ul" sx={{ m: 0, p: 0 }}>
            {samples.map((sample) => <Sample key={sample.id} sample={sample} />)}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('tech.runtimeHealth.close')}</Button>
      </DialogActions>
    </Dialog>
  );
}
