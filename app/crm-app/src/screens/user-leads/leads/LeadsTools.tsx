import { useMemo } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { waRuleCount } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { leadColumns } from '@/features/wa-leads/columns';
import type { LeadFacets } from '@/features/wa-leads/types';
import { useLeadFiles } from '@/features/wa-leads/useLeadFiles';
import type { UserLeads } from '@/features/wa-leads/useUserLeads';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import type { WaListRow } from '@/features/wa/types';
import type { AiTagging } from '@/features/wa/useAiTagging';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { WaAiTaggingBar } from '@/screens/wa/WaAiTaggingBar';
import { WaListControls } from '@/screens/wa/WaListControls';
import { CleanUserLeads } from '../CleanUserLeads';
import { FilterSummary } from '../filter/FilterSummary';
import { QuickChips } from './QuickChips';

interface Props {
  leads: UserLeads;
  facets: LeadFacets | null;
  lists: readonly WaListRow[];
  tagging: AiTagging;
  /** What the last action did. */
  status: string | null;
  onFilters: () => void;
  onChanged: () => void;
}

/** Above the leads: New, Import and Clean, the search, the filter, sort and chips, AI tagging and the count. */
export function LeadsTools({
  leads,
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
  const files = useLeadFiles(leads.query, onChanged);
  const countries = facets?.countries;
  const columns = useMemo(() => leadColumns(t, countries ?? []), [t, countries]);
  const rules = waRuleCount(filter);
  const filtersLabel =
    rules > 0 ? t('crmApp.wa.filtersOn', { count: rules }) : t('crmWaLeads.filter.open');
  const { total } = leads.list;
  const listName = lists.find((list) => list.id === listId)?.name;
  return (
    <YStack gap="$3">
      <XStack gap="$2" flexWrap="wrap">
        <YStack flex={1}>
          <DuncitButton
            label={t('crm.userLeads.newUserLead')}
            onPress={() => navigation.navigate('UserLeadEditor', {})}
            fullWidth
            size="sm"
            testID="user-leads-new"
          />
        </YStack>
        <DuncitButton
          label={t('crm.userLeads.import')}
          onPress={files.importFile}
          variant="outline"
          size="sm"
          loading={files.importing}
          testID="user-leads-import"
        />
        <CleanUserLeads onCleaned={onChanged} />
      </XStack>
      {files.imported ? (
        <StatusBox tone="success" message={files.imported} testID="user-leads-imported" />
      ) : null}
      {files.error ? (
        <TabAlert tone="danger" onClose={files.clearError} testID="user-leads-file-error">
          {files.error}
        </TabAlert>
      ) : null}
      <WaListControls
        id="crm-user-leads"
        label={t('shell.nav.whatsappLeads')}
        columns={columns}
        state={leads}
        searchPlaceholder={t('crmApp.userLeads.search')}
        testID="user-leads"
      />
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={filtersLabel}
          // The list's column filters are a "Filters" button too.
          accessibilityLabel={`${filtersLabel}. ${t('crmWaLeads.filter.title')}`}
          onPress={onFilters}
          variant="outline"
          size="sm"
          testID="wa-leads-filters"
        />
        {total > 0 ? (
          <DuncitButton
            label={t('crmWaLeads.bulk.export', { count: total })}
            onPress={files.exportView}
            variant="outline"
            size="sm"
            loading={files.exporting}
            testID="user-leads-export"
          />
        ) : null}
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
