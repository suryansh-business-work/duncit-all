import { useCallback } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { brandLogCard } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { Fact } from '@/components/brand-returns/ReturnDetailSections';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { DeskPager } from '@/components/brand-studio/DeskPager';
import { DeskSearch } from '@/components/brand-studio/DeskSearch';
import { SurfaceCard } from '@/components/SurfaceCard';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { BrandChangeLogsDocument } from '@/graphql/brand-console';
import { useDateFormat } from '@/hooks/useDateFormat';
import { usePagedTable } from '@/hooks/usePagedTable';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

/** Every change made to the brand, newest first, whoever made it. RN twin of BrandLogsPanel. */
export function BrandLogs({ brandId }: Readonly<{ brandId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const fetchPage = useCallback(
    async (query: TableQueryInput) => {
      const data = await graphqlRequest(
        BrandChangeLogsDocument,
        { entityId: brandId, query },
        { auth: true },
      );
      return data.entityChangeLogsTable;
    },
    [brandId],
  );
  const desk = usePagedTable({
    fetchPage,
    sortBy: 'created_at',
    loadFailed: t('mweb.brandOrders.loadFailed'),
  });
  return (
    <YStack gap={16} testID="brand-logs">
      <YStack gap={2}>
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {t('shell.brandConsole.logsTitle')}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('shell.brandConsole.logsSubtitle')}
        </Text>
      </YStack>
      <DeskSearch
        value={desk.search}
        onChange={desk.setSearch}
        label={t('shell.brandConsole.logsSearch')}
        testID="brand-logs-search"
      />
      <DeskBody
        isLoading={desk.isLoading}
        error={desk.error}
        isEmpty={desk.rows.length === 0}
        emptyTitle={t('shell.brandConsole.logsEmpty')}
        emptyIcon="history"
        onRetry={desk.reload}
        testID="brand-logs"
      >
        {desk.rows.map((row) => {
          const card = brandLogCard(t, row);
          return (
            <SurfaceCard key={row.id} gap={8} testID={`brand-log-${row.id}`}>
              <XStack gap={8} alignItems="center" justifyContent="space-between">
                <Text flex={1} fontSize={14} fontWeight="700" color="$color">
                  {card.title}
                </Text>
                <ToneChip label={card.action} tone={card.tone} />
              </XStack>
              <Fact label={t('shell.brandConsole.colOld')} value={card.oldValue} />
              <Fact label={t('shell.brandConsole.colNew')} value={card.newValue} />
              <Text fontSize={12} color="$muted">
                {card.by} · {formatDateTime(row.created_at)}
              </Text>
            </SurfaceCard>
          );
        })}
        <DeskPager
          page={desk.page}
          pages={desk.pages}
          onPage={desk.setPage}
          testID="brand-logs-pager"
        />
      </DeskBody>
    </YStack>
  );
}
