import { Typography } from '@mui/material';
import type { IntelConnector } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { untilTime } from '../../lib/time';

/** Why a connector does not sync by itself (literal keys for the translation gate). */
const OFF_KEYS: Record<string, string> = {
  PAUSED: 'intel.sync.schedule.PAUSED',
  PAUSED_ALL: 'intel.sync.schedule.PAUSED_ALL',
  OFF: 'intel.sync.schedule.OFF',
  DISABLED: 'intel.sync.schedule.DISABLED',
};

/** When a connector syncs by itself next, or why it does not. */
export default function ScheduleLine({ connector: c }: Readonly<{ connector: IntelConnector }>) {
  const { t } = useTranslation();
  const offKey = OFF_KEYS[c.schedule];
  return (
    <Typography variant="caption" color="text.secondary" component="p">
      {offKey ? t(offKey) : t('intel.sync.schedule.ON', { vars: { when: untilTime(c.next_sync_at, t) } })}
    </Typography>
  );
}
