import Grid from '@mui/material/Grid';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { StatCard } from '@duncit/ui';
import type { DiagnosticsView } from '../queries';
import type { Translate } from '../shared';

type Gateway = DiagnosticsView['gateways'][number];

/** The Baileys gateway in one word: its version when it answers, else whether it is set up at all. */
function baileysValue(gateway: Gateway | undefined, t: Translate): string {
  if (!gateway?.configured) return t('openwa.dashboard.baileysOff');
  if (!gateway.reachable) return t('openwa.dashboard.baileysDown');
  return gateway.version ?? t('openwa.unknown');
}

/** The gateway at a glance: its version against the assessed one, engine, accounts, events, failures. */
export default function GatewayStats({ diagnostics: d }: Readonly<{ diagnostics: DiagnosticsView }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const connected = d.accounts.filter((account) => account.status === 'CONNECTED').length;
  const baileys = d.gateways.find((gateway) => gateway.engine === 'baileys');
  const cards = [
    {
      label: t('openwa.dashboard.version'),
      value: d.gateway_version ?? t('openwa.unknown'),
      hint: d.version_drift ? t('openwa.dashboard.versionDrift', { vars: { assessed: d.assessed_version } }) : t('openwa.dashboard.versionAssessed', { vars: { assessed: d.assessed_version } }),
    },
    { label: t('openwa.dashboard.engine'), value: d.engine ?? t('openwa.unknown'), hint: d.reachable ? t('openwa.dashboard.reachable') : t('openwa.dashboard.unreachable') },
    { label: t('openwa.dashboard.accounts'), value: t('openwa.dashboard.accountsValue', { vars: { connected, total: d.accounts.length } }), hint: '' },
    { label: t('openwa.dashboard.events24h'), value: d.events_last_24h, hint: d.last_event_at ? t('openwa.dashboard.lastEvent', { vars: { time: formatDateTime(d.last_event_at) } }) : t('openwa.dashboard.noEvent') },
    { label: t('openwa.dashboard.deliveryFailures'), value: d.delivery_failures ?? t('openwa.unknown'), hint: '' },
    { label: t('openwa.dashboard.baileys'), value: baileysValue(baileys, t), hint: baileys?.message ?? '' },
    { label: t('openwa.dashboard.unassessed'), value: d.unassessed, hint: t('openwa.dashboard.checkedAt', { vars: { time: formatDateTime(d.checked_at) } }) },
  ];
  return (
    <Grid container spacing={2}>
      {cards.map((card) => (
        <Grid key={card.label} size={{ xs: 12, sm: 6, lg: 4 }}>
          <StatCard label={card.label} value={card.value} hint={card.hint} />
        </Grid>
      ))}
    </Grid>
  );
}
