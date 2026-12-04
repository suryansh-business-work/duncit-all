import { Link as RouterLink } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { OPENWA_DIAGNOSTICS, OPENWA_ENSURE_WEBHOOKS } from '../queries';
import { OPENWA_PATHS, useAction } from '../shared';
import AccountsTable from './AccountsTable';
import ChecksCard from './ChecksCard';
import GatewayStats from './GatewayStats';

/** Tech › OpenWA › Dashboard: is the gateway reachable, assessed, connected and sending events. */
export default function OpenWaDashboardPage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data, loading, error, refetch } = useQuery(OPENWA_DIAGNOSTICS, { fetchPolicy: 'cache-and-network' });
  const [ensure] = useMutation(OPENWA_ENSURE_WEBHOOKS);
  const { run, pending } = useAction();
  const diagnostics = data?.openwaDiagnostics;

  const register = async () => {
    const ok = await confirm({ title: t('openwa.dashboard.registerTitle'), message: t('openwa.dashboard.registerMessage'), confirmLabel: t('openwa.dashboard.register') });
    if (!ok) return;
    const result = await run('register', () => ensure(), '');
    const states = result?.data?.openwaEnsureWebhooks;
    if (!states) return;
    const failed = states.filter((state) => state.status === 'FAILED' || state.status === 'NOT_CONFIGURED').length;
    const notice = { vars: { done: states.length - failed, failed } };
    await run('refresh', () => refetch(), failed ? t('openwa.dashboard.registeredSome', notice) : t('openwa.dashboard.registered', notice));
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('openwa.dashboard.title')}
        subtitle={t('openwa.dashboard.subtitle')}
        actions={
          <Stack direction="row" spacing={1}>
            <DuncitButton variant="outlined" component={RouterLink} to={OPENWA_PATHS.coverage}>
              {t('openwa.dashboard.openCoverage')}
            </DuncitButton>
            <DuncitButton loading={pending === 'register'} disabled={!diagnostics} onClick={register}>
              {t('openwa.dashboard.register')}
            </DuncitButton>
          </Stack>
        }
      />
      <QueryGuard loading={loading && !diagnostics} error={diagnostics ? undefined : error} errorText={parseApiError(error)}>
        {diagnostics ? (
          <Stack spacing={2.5}>
            <GatewayStats diagnostics={diagnostics} />
            <ChecksCard checks={diagnostics.checks} />
            <Card variant="outlined">
              <CardContent>
                <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
                  {t('openwa.dashboard.accountsTitle')}
                </Typography>
                <AccountsTable diagnostics={diagnostics} />
              </CardContent>
            </Card>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
