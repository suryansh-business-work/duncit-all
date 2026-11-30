import { Text, YStack } from 'tamagui';
import { WA_LOG_SOURCES, waLogLevelView, waLogSourceKey } from '@duncit/utils';

import { FilterChips } from '@/components/mobile/FilterChips';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import { LOG_LEVELS, type LogLevel, type LogView, type useWaLogs } from '@/features/wa/useWaLogs';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  state: ReturnType<typeof useWaLogs>;
  /** What the last action did. */
  status: string | null;
}

/** Above the logs: open or handled, the level, where it came from, and a search. */
export function LogFilters({ state, status }: Readonly<Props>) {
  const { t } = useTranslation();
  const all = t('crmWaGen.logs.showAll');
  return (
    <YStack gap="$3" paddingVertical="$3">
      <Text color="$muted" paddingHorizontal={MOBILE.gutter}>
        {t('crmWaGen.logs.intro')}
      </Text>
      <FilterChips<LogView>
        options={[
          { key: 'open', label: t('crmWaGen.logs.showOpen') },
          { key: 'handled', label: t('crmWaGen.logs.showHandled') },
          { key: 'all', label: all },
        ]}
        value={state.view}
        onChange={state.setView}
        label={t('crmWaGen.logs.show')}
        showLabel
        testID="wa-logs-view"
      />
      <FilterChips<LogLevel>
        options={[
          { key: 'ALL', label: all },
          ...LOG_LEVELS.map((key) => ({ key, label: t(waLogLevelView(key).labelKey) })),
        ]}
        value={state.level}
        onChange={state.setLevel}
        label={t('crmWaGen.logs.colLevel')}
        showLabel
        testID="wa-logs-level"
      />
      <FilterChips<string>
        options={[
          { key: 'ALL', label: all },
          ...WA_LOG_SOURCES.map((key) => ({ key, label: t(waLogSourceKey(key)) })),
        ]}
        value={state.source}
        onChange={state.setSource}
        label={t('crmWaGen.logs.colSource')}
        showLabel
        testID="wa-logs-source"
      />
      <YStack gap="$3" paddingHorizontal={MOBILE.gutter}>
        <SearchBar
          value={state.search}
          onChange={state.setSearch}
          placeholder={t('crmWaGen.logs.search')}
          testID="wa-logs-search"
        />
        {status ? <StatusBox tone="success" message={status} testID="wa-logs-status" /> : null}
      </YStack>
    </YStack>
  );
}
