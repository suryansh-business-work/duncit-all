import { useQuery, useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard } from '@duncit/ui';
import { notify } from '@duncit/dialogs';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { healthColor } from './labels';
import { WARMUP_CHECK_DOMAIN, WARMUP_DASHBOARD, type WarmupDashboardData, type WarmupDomainHealth } from './queries';

function Check({ ok, label, detail }: Readonly<{ ok: boolean; label: string; detail: string }>) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Chip size="small" color={ok ? 'success' : 'error'} label={label} />
      <Typography variant="caption" noWrap title={detail} sx={{ color: 'text.secondary', minWidth: 0 }}>
        {detail}
      </Typography>
    </Stack>
  );
}

/** Domain health tab: SPF, DKIM, DMARC, MX and blocklists of every domain the pool sends from (checked daily). */
export default function DomainsTab() {
  const { t } = useTranslation();
  const query = useQuery<{ emailWarmupDashboard: WarmupDashboardData }>(WARMUP_DASHBOARD, { variables: { days: 14 }, fetchPolicy: 'cache-and-network' });
  const [check, checking] = useMutation(WARMUP_CHECK_DOMAIN, { refetchQueries: [WARMUP_DASHBOARD] });
  const domains = query.data?.emailWarmupDashboard.domains;

  const recheck = async (domain: string) => {
    try {
      await check({ variables: { domain } });
      notify(t('emailWarmup.domains.checked', { vars: { domain } }), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  const none = t('emailWarmup.domains.missing');
  const card = (d: WarmupDomainHealth) => (
    <Card key={d.domain} variant="outlined">
      <CardContent>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Stack>
            <Typography variant="subtitle1">{d.domain}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('emailWarmup.domains.checkedAt', { vars: { when: formatDateTime(d.checked_at) } })}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Typography variant="h5" component="p" sx={{ color: healthColor(d.score) }}>{`${d.score}/100`}</Typography>
            <DuncitButton size="small" variant="outlined" startIcon={<RefreshIcon />} loading={checking.loading} onClick={() => recheck(d.domain)} aria-label={t('emailWarmup.domains.recheckLabel', { vars: { domain: d.domain } })}>
              {t('emailWarmup.domains.recheck')}
            </DuncitButton>
          </Stack>
        </Stack>
        <Stack spacing={1}>
          <Check ok={!!d.spf} label="SPF" detail={d.spf || none} />
          <Check ok={d.dkim_selectors.length > 0} label="DKIM" detail={d.dkim_selectors.join(', ') || none} />
          <Check ok={!!d.dmarc} label="DMARC" detail={d.dmarc || none} />
          <Check ok={d.mx.length > 0} label="MX" detail={d.mx.join(', ') || none} />
          <Check ok={d.blacklisted_on.length === 0} label={t('emailWarmup.domains.blocklists')} detail={d.blacklisted_on.join(', ') || t('emailWarmup.domains.notListed')} />
          {d.unchecked_lists.length ? (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('emailWarmup.domains.unchecked', { vars: { lists: d.unchecked_lists.join(', ') } })}
            </Typography>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );

  return (
    <QueryGuard loading={query.loading && !domains} error={query.error}>
      <Stack spacing={2}>
        <Alert severity="info">{t('emailWarmup.domains.intro')}</Alert>
        {domains?.length ? domains.map(card) : <Typography sx={{ color: 'text.secondary' }}>{t('emailWarmup.domains.empty')}</Typography>}
      </Stack>
    </QueryGuard>
  );
}
