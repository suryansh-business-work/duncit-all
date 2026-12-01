import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DetailsDrawer, InfoRow, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { aiLimitUsd, aiTokens } from '@duncit/utils';
import { useDateFormat } from '@duncit/app-settings';
import { AI_LIMIT_ALLOWANCE, AI_USAGE_REPORT, type Allowance, type UsageReport } from '../queries';
import StateChip from '../shared/StateChip';
import UsageBar from '../shared/UsageBar';
import UsageLines from '../shared/UsageLines';

const RANGE_DAYS = 30;

interface Props {
  userId: string | null;
  onClose: () => void;
}

/** One person's AI usage in depth: their limit, and where, on what and for what they used it. */
export default function PersonDrawer({ userId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const options = { skip: !userId, fetchPolicy: 'cache-and-network' as const };
  const allowance = useQuery<{ aiLimitAllowance: Allowance }>(AI_LIMIT_ALLOWANCE, { ...options, variables: { scope: 'USER', key: userId } });
  const history = useQuery<{ aiUsageReport: UsageReport }>(AI_USAGE_REPORT, { ...options, variables: { user_id: userId, range_days: RANGE_DAYS } });
  const row = allowance.data?.aiLimitAllowance;
  const report = history.data?.aiUsageReport;

  return (
    <DetailsDrawer open={Boolean(userId)} title={row?.name || t('ai.limits.unknownPerson')} subtitle={row?.email} closeLabel={t('ai.limits.close')} onClose={onClose}>
      <QueryGuard loading={allowance.loading && !row} error={row ? undefined : allowance.error} errorText={t('ai.limits.loadFailed')}>
        {() =>
          row ? (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <StateChip state={row.state} />
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {row.custom ? t('ai.limits.person.ownLimit') : t('ai.limits.person.defaultLimit')}
                </Typography>
              </Stack>
              <UsageBar row={row} />
              <InfoRow label={t('ai.limits.people.calls')} value={aiTokens(row.calls)} />
              <InfoRow label={t('ai.limits.people.refused')} value={aiTokens(row.blocked_calls)} />
              <InfoRow label={t('ai.limits.people.tokens')} value={aiTokens(row.used_tokens)} />
              {row.bonus_usd > 0 && <InfoRow label={t('ai.limits.person.extra')} value={aiLimitUsd(row.bonus_usd)} />}
              {row.last_used_at && <InfoRow label={t('ai.limits.people.lastUsed')} value={formatDateTime(row.last_used_at)} />}
              {row.note !== '' && <InfoRow label={t('ai.limits.form.note')} value={row.note} />}
              {row.updated_by_name !== '' && <InfoRow label={t('ai.limits.person.changedBy')} value={row.updated_by_name} />}
              <Typography variant="subtitle2" component="h3">
                {t('ai.limits.person.history', { vars: { days: RANGE_DAYS } })}
              </Typography>
              {report && (
                <Stack spacing={2}>
                  <UsageLines title={t('ai.limits.history.byApp')} rows={report.by_app} />
                  <UsageLines title={t('ai.limits.history.byDevice')} rows={report.by_device} />
                  <UsageLines title={t('ai.limits.history.byFeature')} rows={report.by_feature} />
                </Stack>
              )}
            </Stack>
          ) : null
        }
      </QueryGuard>
    </DetailsDrawer>
  );
}
