import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { waRuleCount } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SearchBar } from '@/components/mobile/SearchBar';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import type { WaListRow } from '@/features/wa/types';
import type { AiTagging } from '@/features/wa/useAiTagging';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { WaAiTaggingBar } from '@/screens/wa/WaAiTaggingBar';
import { CleanUserLeads } from '../CleanUserLeads';
import { FilterSummary } from '../filter/FilterSummary';
import { QuickChips } from './QuickChips';

interface Props {
  search: string;
  onSearch: (search: string) => void;
  total: number;
  facets: LeadFacets | null;
  lists: readonly WaListRow[];
  tagging: AiTagging;
  /** What the last action did. */
  status: string | null;
  onFilters: () => void;
  onChanged: () => void;
}

/** Above the leads: New and Clean, the search, the filter and its chips, AI tagging and the count. */
export function LeadsTools({
  search,
  onSearch,
  total,
  facets,
  lists,
  tagging,
  status,
  onFilters,
  onChanged,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { filter, listId, setFilter, setListId, clear } = useLeadsView();
  const rules = waRuleCount(filter);
  const listName = lists.find((list) => list.id === listId)?.name;
  return (
    <YStack gap="$3">
      <XStack gap="$2">
        <YStack flex={1}>
          <DuncitButton
            label={t('crm.userLeads.newUserLead')}
            onPress={() => navigation.navigate('UserLeadEditor', {})}
            fullWidth
            size="sm"
            testID="user-leads-new"
          />
        </YStack>
        <CleanUserLeads onCleaned={onChanged} />
      </XStack>
      <SearchBar
        value={search}
        onChange={onSearch}
        placeholder={t('crmApp.userLeads.search')}
        testID="user-leads-search"
      />
      <XStack>
        <DuncitButton
          label={
            rules > 0 ? t('crmApp.wa.filtersOn', { count: rules }) : t('crmWaLeads.filter.open')
          }
          onPress={onFilters}
          variant="outline"
          size="sm"
          testID="wa-leads-filters"
        />
      </XStack>
      <QuickChips />
      <FilterSummary
        filter={filter}
        listName={listId ? (listName ?? t('crmWaLeads.filter.unknownList')) : ''}
        facets={facets}
        onChange={setFilter}
        onCloseList={() => setListId('')}
        onClear={clear}
      />
      <WaAiTaggingBar tagging={tagging} />
      {status ? <StatusBox tone="success" message={status} testID="wa-leads-status" /> : null}
      {total > 0 ? (
        <Text color="$muted" fontSize="$2" aria-live="polite">
          {t('crmApp.leads.count', { count: total })}
        </Text>
      ) : null}
    </YStack>
  );
}
