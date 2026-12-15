import { useCallback, useMemo, type ReactNode } from 'react';
import { Alert, Box, Button, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import PhoneForwardedIcon from '@mui/icons-material/PhoneForwarded';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { crmActivityIsEmpty, crmActivityTiles, parseApiError, type CrmActivityTileKey } from '@duncit/utils';
import type { ActivityPoint, MyActivity } from '../../../api/myActivity.gql';
import LeadStatTile from '../../../components/LeadStatTile';
import AnalyticsTable from '../../lead-quality-analytics/AnalyticsTable';
import ActivityPeriodPicker from './ActivityPeriodPicker';
import { activityColumns, periodText } from './activityColumns';
import { useMyActivity } from './useMyActivity';

const SCOPE = 'crm/MyActivityCard';
const pointId = (row: ActivityPoint) => row.period;

const TILE_LOOK: Record<CrmActivityTileKey, { icon: ReactNode; accent: 'primary' | 'info' | 'success' }> = {
  calls: { icon: <PhoneForwardedIcon fontSize="small" />, accent: 'primary' },
  status_changes: { icon: <SwapHorizIcon fontSize="small" />, accent: 'info' },
  manual_logs: { icon: <EditNoteIcon fontSize="small" />, accent: 'success' },
};

function ActivityReport({ report }: Readonly<{ report: MyActivity }>) {
  const { t } = useTranslation();
  const { bucket } = report;
  const columns = useMemo(() => activityColumns(t, bucket), [t, bucket]);
  const searchOf = useCallback((row: ActivityPoint) => periodText(row.period, bucket), [bucket]);
  const heading = t(bucket === 'DAY' ? 'crmMyActivity.breakdown.day' : 'crmMyActivity.breakdown.month');

  return (
    <>
      <Box
        component="section"
        aria-label={t('crmMyActivity.title')}
        sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(3, minmax(0, 1fr))' } }}
      >
        {crmActivityTiles(report).map((tile) => (
          <Box key={tile.key} data-testid={`activity-tile-${tile.key}`} sx={{ display: 'flex', minWidth: 0 }}>
            <LeadStatTile
              label={t(`crmMyActivity.tile.${tile.key}`)}
              value={tile.value.toLocaleString()}
              icon={TILE_LOOK[tile.key].icon}
              accent={TILE_LOOK[tile.key].accent}
              hint={
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t(tile.hint.key, { vars: tile.hint.vars })}
                </Typography>
              }
            />
          </Box>
        ))}
      </Box>
      <Stack spacing={1}>
        <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
          {heading}
        </Typography>
        {crmActivityIsEmpty(report) ? (
          <Typography sx={{ color: 'text.secondary' }} data-testid="activity-empty">
            {t('crmMyActivity.empty')}
          </Typography>
        ) : (
          <AnalyticsTable
            tableId="crm.home.myActivity"
            ariaLabel={heading}
            rows={report.trend}
            columns={columns}
            getRowId={pointId}
            searchOf={searchOf}
            emptyText={t('crmMyActivity.empty')}
          />
        )}
      </Stack>
    </>
  );
}

/**
 * CRM home › Your recent activity: the signed-in person's calls (and to how
 * many people), lead stage changes and manual logs for the period picked —
 * Today first — with a day-by-day (or month-by-month) breakdown.
 */
export default function MyActivityCard() {
  const { t } = useTranslation();
  const { pick, setPick, window, report, loading, error, refetch } = useMyActivity();

  return (
    <Card component="section" aria-labelledby="my-activity-title" data-testid="my-activity">
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography id="my-activity-title" component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
              {t('crmMyActivity.title')}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('crmMyActivity.subtitle')}
            </Typography>
          </Box>
          <ActivityPeriodPicker pick={pick} onChange={setPick} />
          {!window && <Alert severity="info">{t('crmMyActivity.pickBoth')}</Alert>}
          {loading && <LinearProgress aria-label={t('crmMyActivity.title')} />}
          {error ? (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), logs.portal.crm, SCOPE, 'retry')}>
                  {t('crmMyActivity.retry')}
                </Button>
              }
            >
              {t('crmMyActivity.loadFailed')} {parseApiError(error)}
            </Alert>
          ) : (
            report && <ActivityReport report={report} />
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
