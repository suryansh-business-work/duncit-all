import { Card, CardContent, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { StatusChip } from '@duncit/ui';
import type { DiagnosticsView } from '../queries';
import { STATE_COLORS, stateLabel, type Translate } from '../shared';

function checkTitle(key: string, t: Translate): string {
  const titles: Record<string, string> = {
    gateway: t('openwa.dashboard.check.gateway'),
    version: t('openwa.dashboard.check.version'),
    registry: t('openwa.dashboard.check.registry'),
    engine: t('openwa.dashboard.check.engine'),
    accounts: t('openwa.dashboard.check.accounts'),
    webhooks: t('openwa.dashboard.check.webhooks'),
    events: t('openwa.dashboard.check.events'),
    deliveries: t('openwa.dashboard.check.deliveries'),
    baileys: t('openwa.dashboard.check.baileys'),
    groups: t('openwa.dashboard.check.groups'),
  };
  return titles[key] ?? key;
}

/** Each diagnostic the server ran, OK / WARN / FAIL, with what it found. */
export default function ChecksCard({ checks }: Readonly<{ checks: DiagnosticsView['checks'] }>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {t('openwa.dashboard.checks')}
        </Typography>
        <List dense aria-label={t('openwa.dashboard.checks')}>
          {checks.map((check) => (
            <ListItem key={check.key} disableGutters divider>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', width: '100%' }}>
                <StatusChip size="small" status={check.state} label={stateLabel(check.state, t)} colorMap={STATE_COLORS} />
                <ListItemText primary={checkTitle(check.key, t)} secondary={check.message} />
              </Stack>
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
}
