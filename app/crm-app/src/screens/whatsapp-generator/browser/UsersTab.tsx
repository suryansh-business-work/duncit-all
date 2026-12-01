import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { accountNames } from '@/features/wa/accounts';
import type { WaAccount } from '@/features/wa/types';
import {
  activeFilterNames,
  type ContactFilters,
} from '@/features/whatsapp-generator/contactFilters';
import { contactColumns } from '@/features/whatsapp-generator/columns';
import type { ContactFacetsState } from '@/features/whatsapp-generator/useContactFacets';
import { useContacts } from '@/features/whatsapp-generator/useContacts';
import { useReloadRef, type ReloadRef } from '@/hooks/useReloadRef';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { BulkBar } from '@/screens/wa/BulkBar';
import { WaListControls } from '@/screens/wa/WaListControls';
import { AddToLeadsSheet } from './AddToLeadsSheet';
import { BrowserList } from './BrowserList';
import { ContactFiltersSheet } from './ContactFiltersSheet';
import { ContactRow } from './ContactRow';

interface Props {
  filters: ContactFilters;
  facets: ContactFacetsState;
  accounts: readonly WaAccount[];
  top: ReactElement;
  /** Set to this list's reload, for the header's actions. */
  reloadRef: ReloadRef;
}

/** The quick filters' button, what is on in words, and Clear. */
function FilterTools({
  filters,
  onOpen,
}: Readonly<{ filters: ContactFilters; onOpen: () => void }>) {
  const { t } = useTranslation();
  const names = activeFilterNames(t, filters.values);
  return (
    <YStack gap="$2">
      <XStack gap="$2" alignItems="center" flexWrap="wrap">
        <DuncitButton
          label={
            names.length > 0
              ? t('crmApp.wa.filtersOn', { count: names.length })
              : t('crmWaGen.filters.title')
          }
          onPress={onOpen}
          variant="outline"
          size="sm"
          testID="wa-filters-open"
        />
        {names.length > 0 ? (
          <DuncitButton
            label={t('crmWaGen.filters.clear')}
            onPress={filters.clear}
            variant="ghost"
            size="sm"
            testID="wa-filters-reset"
          />
        ) : null}
      </XStack>
      <Text color="$muted" fontSize="$2" role="status" aria-live="polite">
        {names.length > 0
          ? t('crmWaGen.filters.active', { count: names.length, vars: { names: names.join(', ') } })
          : t('crmWaGen.filters.none')}
      </Text>
    </YStack>
  );
}

/** Everyone extracted from WhatsApp: filter, select, add to leads, or open one person. */
export function UsersTab({ filters, facets, accounts, top, reloadRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const contacts = useContacts(filters);
  const { list, picked } = contacts;
  const countries = facets.facets?.countries;
  const columns = useMemo(
    () => contactColumns(t, countries ?? [], accounts),
    [t, countries, accounts],
  );
  const [filtering, setFiltering] = useState(false);
  const [adding, setAdding] = useState(false);
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, 'crm-app/WhatsAppUsers', 'reload'),
    [refresh],
  );
  useReloadRef(reloadRef, reload);
  // Back from a person who was added to leads there.
  useReturnFocus(reload);
  const open = useCallback((id: string) => navigation.navigate('WaContact', { id }), [navigation]);
  const { count } = picked;
  const chosen = count > 0 ? t('crmWaGen.bulk.selected', { count }) : t('crmWaGen.bulk.none');

  return (
    <YStack flex={1}>
      <BrowserList
        list={list}
        controls={
          <WaListControls
            id="crm-wa-contacts"
            label={t('crmWaGen.users.table')}
            columns={columns}
            state={contacts}
            searchPlaceholder={t('crmWaGen.users.search')}
            testID="wa-users"
          />
        }
        empty={t('crmWaGen.users.empty')}
        top={top}
        tools={<FilterTools filters={filters} onOpen={() => setFiltering(true)} />}
        extraData={picked}
        renderRow={(row) => (
          <ContactRow
            row={row}
            accounts={accountNames(row.accounts, accounts)}
            ticked={picked.has(row.id)}
            onToggle={picked.toggle}
            onOpen={open}
          />
        )}
      />
      {list.total > 0 ? (
        <BulkBar
          label={t('crmWaGen.bulk.label')}
          status={picked.all ? t('crmWaGen.bulk.allSelected', { count }) : chosen}
          selection={picked}
          selectAllLabel={t('crmWaGen.bulk.selectAll', { count: list.total })}
          clearLabel={t('crmWaGen.bulk.clear')}
          actions={[
            {
              key: 'add',
              label: t('crmWaGen.bulk.add'),
              icon: 'person-add',
              onPress: () => setAdding(true),
            },
          ]}
          testID="wa-users-bar"
        />
      ) : null}
      {filtering ? (
        <ContactFiltersSheet
          filters={filters}
          facets={facets}
          onClose={() => setFiltering(false)}
        />
      ) : null}
      {adding ? (
        <AddToLeadsSheet
          selection={picked.input()}
          count={count}
          onClose={() => setAdding(false)}
          onAdded={() => {
            picked.clear();
            reload();
          }}
        />
      ) : null}
    </YStack>
  );
}
