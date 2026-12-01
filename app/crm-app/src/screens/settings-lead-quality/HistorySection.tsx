import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';

import { LocalTable, type ListField, type ListSort } from '@/components/list-controls';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';

interface Props<R> {
  /** The portal table's id. */
  id: string;
  title: string;
  searchLabel: string;
  emptyLabel: string;
  rows: readonly R[];
  fields: readonly ListField[];
  /** Words for a cell the row holds raw, in a downloaded file. */
  values: Readonly<Record<string, (row: R) => unknown>>;
  defaultSort: ListSort;
  loading: boolean;
  error: string | null;
  /** The text a row is found by. */
  searchOf: (row: R) => string;
  renderRow: (row: R) => ReactNode;
  testID: string;
}

/** A list section of the settings page (the portal's version history and change log tables): searched, sorted, filtered. */
export function HistorySection<R>({
  title,
  searchLabel,
  emptyLabel,
  loading,
  error,
  testID,
  ...table
}: Readonly<Props<R>>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2" testID={testID}>
      <Text fontWeight="700" fontSize="$5" role="heading">
        {title}
      </Text>
      {error ? <AuthAlert message={error} testID={`${testID}-error`} /> : null}
      <LocalTable<R>
        {...table}
        label={title}
        searchPlaceholder={searchLabel}
        empty={loading ? t('crm.leadQualitySettings.loading') : emptyLabel}
        testID={testID}
      />
    </YStack>
  );
}
