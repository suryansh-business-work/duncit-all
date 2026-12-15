import { Text, XStack, YStack } from 'tamagui';
import { formatDay } from '@duncit/datetime';
import { fireAndForget, logs } from '@duncit/logs';
import {
  crmActivityIsEmpty,
  crmActivityMonthLabel,
  crmActivityTiles,
  type CrmActivityTileKey,
} from '@duncit/utils';

import { Card } from '@/components/Card';
import { Glyph } from '@/components/mobile/Glyph';
import type { IconName } from '@/components/mobile/EmptyState';
import { StateView } from '@/components/StateView';
import { RADII } from '@/constants/design';
import { useMyActivity, type MyActivityData } from '@/features/my-activity/useMyActivity';
import { useTranslation } from '@/hooks/useTranslation';
import { ActivityPeriodPicker } from './ActivityPeriodPicker';

const TILE_ICON: Record<CrmActivityTileKey, IconName> = {
  calls: 'phone-forwarded',
  status_changes: 'swap-horiz',
  manual_logs: 'edit-note',
};

const SCOPE = 'crm-app/MyActivityCard';

const COUNTS = ['calls', 'status_changes', 'manual_logs'] as const;

/** A point's period as shown: the day in the admin's date format, or the month by name (the portal's words). */
const periodText = (period: string, bucket: MyActivityData['bucket']) =>
  bucket === 'DAY' ? formatDay(period) : crmActivityMonthLabel(period);

function ActivityReport({ report }: Readonly<{ report: MyActivityData }>) {
  const { t } = useTranslation();
  const heading = t(
    report.bucket === 'DAY' ? 'crmMyActivity.breakdown.day' : 'crmMyActivity.breakdown.month',
  );
  return (
    <YStack gap="$3">
      {crmActivityTiles(report).map((tile) => (
        <XStack
          key={tile.key}
          gap="$3"
          alignItems="center"
          padding="$2.5"
          borderRadius={RADII.sm}
          backgroundColor="$soft"
          testID={`activity-tile-${tile.key}`}
        >
          <Glyph icon={{ name: TILE_ICON[tile.key] }} ink="accentText" />
          <YStack flex={1}>
            <Text color="$muted" fontSize="$2">
              {t(`crmMyActivity.tile.${tile.key}`)}
            </Text>
            <Text color="$muted" fontSize="$1">
              {t(tile.hint.key, { vars: tile.hint.vars })}
            </Text>
          </YStack>
          <Text fontSize="$7" fontWeight="800">
            {tile.value.toLocaleString()}
          </Text>
        </XStack>
      ))}
      <Text fontWeight="700" role="heading">
        {heading}
      </Text>
      {crmActivityIsEmpty(report) ? (
        <Text color="$muted" testID="activity-empty">
          {t('crmMyActivity.empty')}
        </Text>
      ) : (
        <YStack role="list" aria-label={heading}>
          <XStack paddingVertical="$1.5" borderBottomWidth={1} borderColor="$borderColor">
            <Text flex={2} color="$muted" fontSize="$2">
              {t(
                report.bucket === 'DAY' ? 'crmMyActivity.column.day' : 'crmMyActivity.column.month',
              )}
            </Text>
            {COUNTS.map((field) => (
              <Text key={field} flex={1} color="$muted" fontSize="$2" textAlign="right">
                {t(`crmMyActivity.column.${field}`)}
              </Text>
            ))}
          </XStack>
          {report.trend.map((point) => (
            <XStack
              key={point.period}
              role="listitem"
              paddingVertical="$1.5"
              borderBottomWidth={1}
              borderColor="$borderColor"
              testID={`activity-row-${point.period}`}
            >
              <Text flex={2}>{periodText(point.period, report.bucket)}</Text>
              {COUNTS.map((field) => (
                <Text key={field} flex={1} textAlign="right" fontWeight="600">
                  {point[field]}
                </Text>
              ))}
            </XStack>
          ))}
        </YStack>
      )}
    </YStack>
  );
}

/**
 * Home › Your recent activity, the twin of the CRM portal home's card: the
 * signed-in person's calls (and to how many people), lead stage changes and
 * manual logs for the period picked — Today first — with a day-by-day (or
 * month-by-month) breakdown.
 */
export function MyActivityCard() {
  const { t } = useTranslation();
  const { pick, setPick, window, report, loading, error, refetch } = useMyActivity(
    t('crmMyActivity.loadFailed'),
  );

  return (
    <Card title={t('crmMyActivity.title')} testID="my-activity">
      <Text color="$muted" fontSize="$2">
        {t('crmMyActivity.subtitle')}
      </Text>
      <ActivityPeriodPicker pick={pick} onChange={setPick} />
      {window ? (
        <StateView
          loading={loading && !report}
          error={error}
          onRetry={() => fireAndForget(refetch(), logs.crmApp, SCOPE, 'retry')}
          rows={3}
        />
      ) : (
        <Text color="$muted" testID="activity-pick-both">
          {t('crmMyActivity.pickBoth')}
        </Text>
      )}
      {report && !error ? <ActivityReport report={report} /> : null}
    </Card>
  );
}
