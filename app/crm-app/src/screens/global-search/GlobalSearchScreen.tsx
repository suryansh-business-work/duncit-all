import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { HERE_PAGE_LIMIT, matchPages } from '@duncit/utils';

import { StateView } from '@/components/StateView';
import { TabBar } from '@/components/TabBar';
import { SearchBar } from '@/components/mobile/SearchBar';
import { appPages } from '@/features/global-search/pages';
import { useGlobalSearch, type SearchMode } from '@/features/global-search/useGlobalSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { AiAnswer } from './AiAnswer';
import { SearchResults } from './SearchResults';

/**
 * The header search: the CRM menu's pages at every level and records from every
 * console the person may open (leads, people, orders…), found on the server
 * as them — the CRM portal's header search, on a phone. "Ask AI" turns a
 * question in plain words into those same searches.
 */
export function GlobalSearchScreen() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<SearchMode>('search');
  const [text, setText] = useState('');
  const search = useGlobalSearch(mode, text);
  const query = text.trim();
  const pages = useMemo(() => appPages(t), [t]);
  const shown = useMemo(
    () =>
      mode === 'ai'
        ? []
        : query
          ? matchPages(pages, query, HERE_PAGE_LIMIT)
          : pages.slice(0, HERE_PAGE_LIMIT),
    [mode, pages, query],
  );
  const modes = [
    { key: 'search', label: t('shell.globalSearch.modeSearch') },
    { key: 'ai', label: t('shell.globalSearch.modeAi') },
  ];
  const nothing =
    search.answered && !search.loading && search.groups.length === 0 && shown.length === 0;
  let hint: string | null = null;
  if (mode === 'ai' && !search.asked) hint = t('shell.globalSearch.aiHint');
  else if (search.tooShort) hint = t('shell.globalSearch.tooShort');
  return (
    <YStack flex={1} backgroundColor="$background" testID="global-search-screen">
      <YStack padding="$3" gap="$2">
        <SearchBar
          value={text}
          onChange={setText}
          placeholder={t(
            mode === 'ai' ? 'shell.globalSearch.placeholderAi' : 'shell.globalSearch.placeholder',
          )}
          onSubmit={mode === 'ai' ? search.ask : undefined}
          testID="search-input"
        />
        <TabBar
          tabs={modes}
          active={mode}
          onChange={(key) => setMode(key as SearchMode)}
          testID="search-mode"
        />
      </YStack>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 12 }}
      >
        {hint ? <StateView empty={hint} emptyIcon="search" /> : null}
        <AiAnswer summary={search.summary} interpreted={search.interpreted} />
        <StateView
          loading={search.loading || search.waiting}
          inline
          error={search.error}
          onRetry={() =>
            fireAndForget(search.retry(), logs.crmApp, 'crm-app/global-search', 'retry')
          }
        />
        {search.failed > 0 ? (
          <StateView
            empty={t('shell.globalSearch.someFailed', { vars: { count: search.failed } })}
            emptyIcon="warning"
          />
        ) : null}
        <SearchResults pages={shown} groups={search.groups} />
        {nothing ? (
          <StateView
            empty={t(
              mode === 'ai' ? 'shell.globalSearch.aiNothing' : 'shell.globalSearch.noResults',
              { vars: { text: query } },
            )}
            emptyIcon="search-off"
          />
        ) : null}
      </ScrollView>
    </YStack>
  );
}
