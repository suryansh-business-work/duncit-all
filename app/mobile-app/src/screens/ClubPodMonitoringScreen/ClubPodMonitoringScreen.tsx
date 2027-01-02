import { useMemo, useState } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { PodAuditLog } from '@duncit/utils';

import { Field } from '@/components/Field';
import { StackScreen } from '@/components/StackScreen';
import { SurfaceCard } from '@/components/SurfaceCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { LoadMoreButton } from '@/components/club-admin/LoadMoreButton';
import { RowDivider } from '@/components/club-admin/NavRow';
import { toPodAuditLog } from '@/components/club-admin/audit-log';
import { AuditLogRow } from '@/components/club-admin/monitoring/AuditLogRow';
import { AuditLogSheet } from '@/components/club-admin/monitoring/AuditLogSheet';
import { SearchPill } from '@/components/pod-list/SearchPill';
import { useClubAdminAuditLogs } from '@/hooks/useClubAdminAuditLogs';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { RiseItem } from '@/animations/RiseItem';

/**
 * Pod Monitoring (AI) — the twin of mWeb's /clubs/monitoring (rule 27): every
 * pod edit, status change and critical action in the admin's clubs, risk-
 * scored by AI, searched server-side and paged on tap. A row opens its full
 * entry — the tracked changes, the note and the AI summary.
 */
export function ClubPodMonitoringScreen() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim());
  const logs = useClubAdminAuditLogs(search);
  const [open, setOpen] = useState<PodAuditLog | null>(null);
  const rows = useMemo(() => logs.rows.map(toPodAuditLog), [logs.rows]);
  const empty = !logs.isLoading && !logs.hasError && rows.length === 0;
  const searchLabel = t('clubAdmin.monitoring.search');

  return (
    <StackScreen header title={t('mweb.meta.clubMonitoring.title')} testID="club-monitoring-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <YStack gap={20} paddingVertical={16} paddingHorizontal={spacing.screen} paddingBottom={48}>
          <Field label={searchLabel} testID="club-monitoring-search">
            <XStack>
              <SearchPill
                testID="field-club-monitoring-search"
                ariaLabel={searchLabel}
                placeholder=""
                value={query}
                onChangeText={setQuery}
              />
            </XStack>
          </Field>
          {logs.isLoading ? (
            <Spinner
              role="progressbar"
              aria-label={t('mweb.a11y.loading')}
              testID="club-monitoring-loading"
              color="$primary"
            />
          ) : null}
          {logs.hasError ? (
            <LoadErrorNotice testID="club-monitoring-error" onRetry={logs.refetch} />
          ) : null}
          {empty ? (
            <Text testID="club-monitoring-empty" fontSize={14} color="$muted" textAlign="center">
              {t('clubAdmin.monitoring.noActivity')}
            </Text>
          ) : null}
          {rows.length > 0 ? (
            <SurfaceCard padding={0} overflow="hidden">
              {rows.map((log, index) => (
                <RiseItem key={log.id} index={index}>
                  {index > 0 ? <RowDivider /> : null}
                  <AuditLogRow
                    log={log}
                    when={formatDateTime(log.created_at)}
                    testID={`club-monitoring-row-${log.id}`}
                    onPress={() => setOpen(log)}
                  />
                </RiseItem>
              ))}
            </SurfaceCard>
          ) : null}
          {logs.hasMore ? (
            <LoadMoreButton
              testID="club-monitoring-more"
              busy={logs.isLoadingMore}
              onPress={logs.loadMore}
            />
          ) : null}
        </YStack>
      </RefreshScrollView>
      <AuditLogSheet
        log={open}
        when={open ? formatDateTime(open.created_at) : ''}
        onClose={() => setOpen(null)}
      />
    </StackScreen>
  );
}
