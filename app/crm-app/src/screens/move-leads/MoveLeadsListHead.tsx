import { ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { CheckRow } from '@/components/CheckRow';
import { SearchBar } from '@/components/mobile/SearchBar';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { MOVE_COLUMNS, nextMoveSort, type MoveSort } from '@/features/lead-move/moveColumns';
import type { LeadToMove } from '@/features/lead-move/useMoveLeads';
import { ListToolsButton, type ListSource } from '@/features/list-tools';
import { MOVE_LEADS_LIMITS } from '@/forms/move-leads';
import { useTranslation } from '@/hooks/useTranslation';

/** The columns the server sorts by, as chips; the one in use shows its direction and turns around. */
function SortChips({
  sort,
  onSort,
}: Readonly<{ sort: MoveSort; onSort: (sort: MoveSort) => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ascending = sort.dir === 'asc';
  const order = ascending ? t('crmApp.leadList.ascending') : t('crmApp.leadList.descending');
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <XStack gap="$2" role="radiogroup" aria-label={t('crmApp.leadList.sortBy')}>
        {MOVE_COLUMNS.map((column) => {
          const selected = column.field === sort.field;
          const label = t(column.labelKey);
          return (
            <SelectChip
              key={column.field}
              label={label}
              accessibilityLabel={selected ? `${label}, ${order}` : label}
              selected={selected}
              onPress={() => onSort(nextMoveSort(sort, column))}
              icon={
                selected ? (
                  <MaterialIcons
                    name={ascending ? 'arrow-upward' : 'arrow-downward'}
                    size={MOBILE.iconSm}
                    color={theme.onPrimarySoft?.val}
                  />
                ) : undefined
              }
              testID={`move-sort-${column.field}`}
            />
          );
        })}
      </XStack>
    </ScrollView>
  );
}

interface Props {
  source: ListSource<LeadToMove>;
  search: string;
  onSearch: (text: string) => void;
  sort: MoveSort;
  onSort: (sort: MoveSort) => void;
  ticked: ReadonlySet<string>;
  onTickAll: (ids: readonly string[]) => void;
  onChanged: () => void;
}

/** The picker's head: its tools, the search, the order, and a tick for every loaded lead. */
export function MoveLeadsListHead({
  source,
  search,
  onSearch,
  sort,
  onSort,
  ticked,
  onTickAll,
  onChanged,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const max = MOVE_LEADS_LIMITS.leads;
  /** As many of the loaded leads as one move takes. */
  const pickable = source.rows.slice(0, max).map((row) => row.id);
  const all = pickable.length > 0 && pickable.every((id) => ticked.has(id));
  /** Ticks made in an earlier search stay; only the loaded leads change. */
  const tickLoaded = (on: boolean) => {
    const others = [...ticked].filter((id) => !pickable.includes(id));
    onTickAll(on ? [...others, ...pickable] : others);
  };
  return (
    <YStack gap="$3">
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontSize="$6" fontWeight="800" role="heading">
          {t('crm.moveLeads.tableLabel')}
        </Text>
        <ListToolsButton source={source} onChanged={onChanged} testID="move-tools" />
      </XStack>
      <SearchBar
        value={search}
        onChange={onSearch}
        placeholder={t('crm.moveLeads.search')}
        testID="move-search"
      />
      <SortChips sort={sort} onSort={onSort} />
      {pickable.length > 0 ? (
        <YStack>
          <CheckRow
            checked={all}
            onChange={tickLoaded}
            label={t('crmApp.listTools.selectLoaded', { count: pickable.length })}
            testID="move-select-all"
          />
          {all && source.rows.length > max ? (
            <Text color="$muted" fontSize="$2" aria-live="polite" testID="move-select-all-cap">
              {t('crm.moveLeads.tooMany', { vars: { max } })}
            </Text>
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  );
}
