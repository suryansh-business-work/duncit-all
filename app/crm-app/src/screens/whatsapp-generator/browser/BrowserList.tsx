import type { ReactElement, ReactNode } from 'react';
import { FlatList } from 'react-native';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import type { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';

interface Props<Row extends { id: string }> {
  list: ReturnType<typeof usePagedSearch<Row>>;
  search: string;
  onSearch: (search: string) => void;
  searchLabel: string;
  empty: string;
  /** The page's own header: the linked account, Extract and the tabs. */
  top: ReactElement;
  /** Between the search and the rows: filters, notices. */
  tools?: ReactNode;
  renderRow: (row: Row) => ReactElement;
  /** Redraws the rows when it changes (a selection). */
  extraData?: unknown;
}

/** One of the browser's lists: searched on the server, read page by page as it scrolls, pulled to refresh. */
export function BrowserList<Row extends { id: string }>({
  list,
  search,
  onSearch,
  searchLabel,
  empty,
  top,
  tools,
  renderRow,
  extraData,
}: Readonly<Props<Row>>) {
  const { t } = useTranslation();
  const refresh = () =>
    fireAndForget(list.refresh(), logs.crmApp, 'crm-app/WhatsAppBrowser', 'refresh');
  return (
    <FlatList
      style={{ flex: 1 }}
      data={list.rows}
      extraData={extraData}
      keyExtractor={(row) => row.id}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshing={false}
      onRefresh={refresh}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
      testID="wa-browser-list"
      ListHeaderComponent={
        <YStack gap="$3" marginBottom="$1">
          {top}
          <SearchBar
            value={search}
            onChange={onSearch}
            placeholder={searchLabel}
            testID="wa-search"
          />
          {tools}
          {list.total > 0 ? (
            <Text color="$muted" fontSize="$2" aria-live="polite">
              {t('crmApp.whatsappGenerator.results', { count: list.total })}
            </Text>
          ) : null}
        </YStack>
      }
      renderItem={({ item }) => renderRow(item)}
      ListEmptyComponent={
        <StateView loading={list.loading} error={list.error} empty={empty} onRetry={refresh} />
      }
      ListFooterComponent={
        list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
      }
    />
  );
}
