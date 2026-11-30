import { useMemo, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField, Typography } from '@mui/material';
import UnsubscribeIcon from '@mui/icons-material/Unsubscribe';
import DoNotDisturbOnIcon from '@mui/icons-material/DoNotDisturbOn';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { DuncitDashboard, type DashboardWidget } from '@duncit/dashboard';
import { DistributionCard, StatCard } from '@duncit/ui';
import { MailPreferenceDetails } from '../details';
import CategoryBreakdown from './CategoryBreakdown';
import { sourceLabel } from '../labels';
import { getMailPreferenceLogColumns } from './columns';
import {
  MAIL_PREFERENCE_ANALYTICS,
  MAIL_PREFERENCE_LOGS_TABLE,
  type MailPreferenceAnalytics,
  type MailPreferenceLogRow,
} from '../queries';

/** The windows an opt-out report is actually read over. */
const RANGES = [7, 30, 90, 365];

const getRowId = (row: MailPreferenceLogRow) => row.id;

/**
 * Mail Preference Analytics — who has asked us to stop writing, about what, from
 * where and why. A row opens the change in full.
 *
 * The numbers come from two places on purpose. The tiles about "right now" read
 * the preference documents; everything windowed reads the change log, because a
 * current-state-only report cannot see somebody who opted out after a campaign
 * and came back a week later — which is the single most useful thing a campaign
 * can learn about itself.
 */
export default function EmailPreferences() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [rangeDays, setRangeDays] = useState(30);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data } = useQuery<{ mailPreferenceAnalytics: MailPreferenceAnalytics }>(
    MAIL_PREFERENCE_ANALYTICS,
    { variables: { range_days: rangeDays }, fetchPolicy: 'cache-and-network' },
  );
  const summary = data?.mailPreferenceAnalytics ?? null;
  const categories = useMemo(
    () => (summary?.by_category ?? []).map((row) => row.category),
    [summary],
  );

  const fetchRows = useApolloTableFetch<MailPreferenceLogRow>(
    client,
    MAIL_PREFERENCE_LOGS_TABLE,
    'mailPreferenceLogsTable',
  );
  const columns = useMemo(
    () => getMailPreferenceLogColumns(t, categories),
    [t, categories],
  );

  const count = (value: number | undefined) => (value ?? 0).toLocaleString();

  const kpi = (id: string, x: number, content: DashboardWidget['content']): DashboardWidget => ({
    id,
    bare: true,
    defaultLayout: { x, y: 0, w: 3, h: 2 },
    minW: 2,
    minH: 2,
    content,
  });

  const widgets: DashboardWidget[] = [
    kpi('people-opted-out', 0, (
      <StatCard
        label={t('mailPreference.analytics.peopleOptedOut')}
        value={count(summary?.people_opted_out)}
        hint={t('mailPreference.analytics.peopleOptedOutHint')}
        icon={<UnsubscribeIcon />}
      />
    )),
    kpi('people-opted-out-all', 3, (
      <StatCard
        label={t('mailPreference.analytics.peopleOptedOutAll')}
        value={count(summary?.people_opted_out_all)}
        hint={t('mailPreference.analytics.peopleOptedOutAllHint')}
        icon={<DoNotDisturbOnIcon />}
      />
    )),
    kpi('opt-outs', 6, (
      <StatCard
        label={t('mailPreference.analytics.optOuts')}
        value={count(summary?.opt_outs)}
        hint={t('mailPreference.analytics.optOutsHint')}
        icon={<TrendingDownIcon />}
      />
    )),
    kpi('opt-ins', 9, (
      <StatCard
        label={t('mailPreference.analytics.optIns')}
        value={count(summary?.opt_ins)}
        hint={t('mailPreference.analytics.optInsHint')}
        icon={<UndoIcon />}
      />
    )),
    {
      id: 'by-category',
      bare: true,
      // One row per mail category — the category list is data, not layout.
      fitContent: true,
      defaultLayout: { x: 0, y: 2, w: 7, h: 6 },
      minW: 3,
      // minH floors the measured height — keep it low or empty states pin a void.
      minH: 2,
      content: <CategoryBreakdown rows={summary?.by_category ?? []} />,
    },
    {
      id: 'by-source',
      bare: true,
      fitContent: true,
      defaultLayout: { x: 7, y: 2, w: 5, h: 6 },
      minW: 3,
      minH: 2,
      // A spike made from an email is a campaign people wanted out of; one made in the app is usually somebody tidying up.
      content: (
        <DistributionCard
          title={t('mailPreference.analytics.bySource')}
          emptyText={t('mailPreference.analytics.noSource')}
          buckets={(summary?.by_source ?? []).map((row) => ({ key: sourceLabel(t, row.key, ''), count: row.count }))}
        />
      ),
    },
    {
      id: 'change-log',
      title: t('mailPreference.analytics.logTitle'),
      disablePadding: true,
      defaultLayout: { x: 0, y: 8, w: 12, h: 8 },
      minW: 4,
      minH: 4,
      content: (
        <DuncitTable<MailPreferenceLogRow>
          ariaLabel={t('mailPreference.analytics.logTitle')}
          tableId="communications-mail-preference-logs"
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          onRowClick={(row) => setOpenId(row.id)}
          emptyText={t('mailPreference.analytics.logEmpty')}
          searchPlaceholder={t('mailPreference.analytics.logSearch')}
          defaultSort={{ field: 'created_at', dir: 'desc' }}
        />
      ),
    },
  ];

  return (
    <>
      <DuncitDashboard
        dashboardId="communications.mailPreferences"
        header={
          <Stack direction="row" spacing={2} sx={{
            alignItems: "flex-start"
          }}>
            <Stack spacing={0.25} sx={{ flex: 1 }}>
              <Typography variant="body2" sx={{
                color: "text.secondary"
              }}>
                {t('mailPreference.analytics.subtitle')}
              </Typography>
            </Stack>
            <TextField
              select
              size="small"
              label={t('mailPreference.analytics.range')}
              value={rangeDays}
              onChange={(event) => setRangeDays(Number(event.target.value))}
              sx={{ minWidth: 170 }}
            >
              {RANGES.map((days) => (
                <MenuItem key={days} value={days}>
                  {t('mailPreference.analytics.rangeDays', { vars: { days } })}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        }
        widgets={widgets}
      />
      <MailPreferenceDetails id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
