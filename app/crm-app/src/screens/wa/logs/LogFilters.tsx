import { useMemo } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { FilterChips } from '@/components/mobile/FilterChips';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import { logColumns } from '@/features/wa/logColumns';
import type { LogView, useWaLogs } from '@/features/wa/useWaLogs';
import { useTranslation } from '@/hooks/useTranslation';
import { EnumChips } from '../EnumChips';
import { WaListControls } from '../WaListControls';

interface Props {
  state: ReturnType<typeof useWaLogs>;
  /** What the last action did. */
  status: string | null;
  /** How many open logs the list has read, which Select all ticks. */
  openCount: number;
  onSelectAll: () => void;
}

/** Above the logs: open or handled, the level, where it came from, a search, the sort and filters, and Select all. */
export function LogFilters({ state, status, openCount, onSelectAll }: Readonly<Props>) {
  const { t } = useTranslation();
  const columns = useMemo(() => logColumns(t), [t]);
  const { controls } = state;
  return (
    <YStack gap="$3" paddingVertical="$3">
      <Text color="$muted" paddingHorizontal={MOBILE.gutter}>
        {t('crmWaGen.logs.intro')}
      </Text>
      <FilterChips<LogView>
        options={[
          { key: 'open', label: t('crmWaGen.logs.showOpen') },
          { key: 'handled', label: t('crmWaGen.logs.showHandled') },
          { key: 'all', label: t('crmWaGen.logs.showAll') },
        ]}
        value={state.view}
        onChange={state.setView}
        label={t('crmWaGen.logs.show')}
        showLabel
        testID="wa-logs-view"
      />
      {columns.map((column) => (
        <EnumChips
          key={column.field}
          controls={controls}
          field={column}
          testID={`wa-logs-${column.field}`}
        />
      ))}
      <YStack gap="$3" paddingHorizontal={MOBILE.gutter}>
        <WaListControls
          id="crm-wa-gateway-logs"
          label={t('crmWaGen.logs.table')}
          columns={columns}
          state={state}
          searchPlaceholder={t('crmWaGen.logs.search')}
          testID="wa-logs"
        />
        {openCount > 0 ? (
          <XStack>
            <DuncitButton
              label={t('crmApp.listTools.selectLoaded', { count: openCount })}
              onPress={onSelectAll}
              variant="ghost"
              size="sm"
              testID="wa-logs-select-all"
            />
          </XStack>
        ) : null}
        {status ? <StatusBox tone="success" message={status} testID="wa-logs-status" /> : null}
      </YStack>
    </YStack>
  );
}
