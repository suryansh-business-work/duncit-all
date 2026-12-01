import { useMemo, type ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ListToolsButton, type ListSource } from '@/features/list-tools';
import { useTranslation } from '@/hooks/useTranslation';
import { ListControls } from './ListControls';
import { toListColumns, type ListField, type ListSort } from './listFields';
import { useLocalTable } from './useLocalTable';

interface Props<Row> {
  /** The portal table's id: the name of a downloaded file. */
  id: string;
  /** What the list shows, for its tools. */
  label: string;
  rows: readonly Row[];
  /** The portal table's columns; a module-level or memoised list. */
  fields: readonly ListField[];
  /** Words for a cell the row holds raw, in a downloaded file. */
  values?: Readonly<Record<string, (row: Row) => unknown>>;
  /** The text a row is found by. */
  searchOf: (row: Row) => string;
  searchPlaceholder?: string;
  defaultSort?: ListSort | null;
  empty: string;
  renderRow: (row: Row) => ReactNode;
  testID: string;
}

/**
 * A portal table over rows already in hand, as a phone list: search, sort,
 * filters and the list's tools on top, ten rows at a time.
 */
export function LocalTable<Row>({
  id,
  label,
  rows,
  fields,
  values,
  searchOf,
  searchPlaceholder,
  defaultSort = null,
  empty,
  renderRow,
  testID,
}: Readonly<Props<Row>>) {
  const { t } = useTranslation();
  const table = useLocalTable(rows, fields, searchOf, defaultSort);
  const { matched } = table;
  const columns = useMemo(() => toListColumns<Row>(fields, values), [fields, values]);
  const source: ListSource<Row> = {
    id,
    label,
    columns,
    rows: table.rows,
    total: matched.length,
    fetchPage: (page, pageSize) =>
      Promise.resolve({ rows: matched.slice((page - 1) * pageSize, page * pageSize) }),
  };
  return (
    <YStack gap="$2">
      <ListControls
        fields={fields}
        controls={table.controls}
        searchPlaceholder={searchPlaceholder ?? t('shell.table.search')}
        trailing={<ListToolsButton source={source} testID={`${testID}-tools`} />}
        testID={testID}
      />
      {table.rows.map(renderRow)}
      {matched.length === 0 ? (
        <Text color="$muted" paddingVertical="$2">
          {empty}
        </Text>
      ) : null}
      {table.hasMore ? (
        <XStack justifyContent="center">
          <DuncitButton
            label={t('crmApp.leads.loadMore')}
            accessibilityLabel={`${t('crmApp.leads.loadMore')}: ${label}`}
            onPress={table.showMore}
            variant="ghost"
            size="sm"
            testID={`${testID}-more`}
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
