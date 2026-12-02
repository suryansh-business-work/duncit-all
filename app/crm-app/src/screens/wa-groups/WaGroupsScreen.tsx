import { useCallback, useRef, useState } from 'react';
import { FlatList } from 'react-native';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { waAccountLabel } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ListRow } from '@/components/mobile/ListRow';
import { SearchBar } from '@/components/mobile/SearchBar';
import { OptionPicker } from '@/components/OptionPicker';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import type { WaAccount } from '@/features/wa/types';
import { useWaAccountList } from '@/features/wa/useWaAccountList';
import type { WaAdminGroup } from '@/features/wa-groups/types';
import { CrmAppWaAdminGroupsDocument } from '@/graphql/waGroupAdmin';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';

const SCOPE = 'crm-app/WaGroups';

/** The groups one connected number is in, searched on the server and read page by page. */
function GroupList({ account }: Readonly<{ account: WaAccount }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [search, setSearch] = useState('');
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      const { waGroups } = await gqlRequest(CrmAppWaAdminGroupsDocument, {
        input: { search: search.trim() || null, page, page_size: pageSize, account: account.phone },
      });
      return { rows: waGroups.items, total: waGroups.total };
    },
    [search, account.phone],
  );
  const list = usePagedSearch<WaAdminGroup>(fetchPage, {
    fallbackError: t('crmApp.common.loadFailed'),
    scope: SCOPE,
  });
  const { refresh } = list;
  // A group made or renamed on the next screen shows on the way back; the first visit loads on its own.
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) fireAndForget(refresh(), logs.crmApp, SCOPE, 'focus');
      seen.current = true;
    }, [refresh]),
  );
  const label = waAccountLabel(account, t('crmWaGen.accounts.unnamed'));
  return (
    <FlatList
      style={{ flex: 1 }}
      data={list.rows}
      keyExtractor={(row) => row.id}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshing={false}
      onRefresh={() => fireAndForget(refresh(), logs.crmApp, SCOPE, 'refresh')}
      keyboardShouldPersistTaps="handled"
      testID="wa-groups-list"
      ListHeaderComponent={
        <YStack gap="$3" marginBottom="$2">
          <DuncitButton
            label={t('marketing.waHub.createGroup')}
            onPress={() =>
              navigation.navigate('WaGroupCreate', { accountKey: account.id, accountLabel: label })
            }
            testID="wa-groups-new"
          />
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder={t('marketing.waHub.search')}
            testID="wa-groups-search"
          />
        </YStack>
      }
      renderItem={({ item }) => (
        <ListRow
          title={item.name || item.group_jid}
          subtitle={[
            item.community_name,
            `${t('marketing.waHub.members')}: ${item.members_count}`,
            item.is_announce ? t('marketing.waHub.adminOnly') : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          onPress={() => navigation.navigate('WaGroup', { accountKey: account.id, group: item })}
          testID={`wa-groups-row-${item.id}`}
        />
      )}
      ListEmptyComponent={
        <StateView
          loading={list.loading}
          error={list.error}
          empty={t('marketing.waHub.none')}
          onRetry={refresh}
        />
      }
      ListFooterComponent={
        list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
      }
    />
  );
}

/** CRM › Tools › WhatsApp Groups: a connected number's groups, a new one, and each one's settings — the portal page's twin. */
export function WaGroupsScreen() {
  const { t } = useTranslation();
  const connected = useWaAccountList().filter(
    (entry) => entry.status === 'CONNECTED' && entry.phone,
  );
  const [picked, setPicked] = useState('');
  const account = connected.find((entry) => entry.id === picked) ?? connected[0];
  return (
    <YStack flex={1} padding={MOBILE.gutter} gap="$3" testID="wa-groups">
      <Text color="$muted">{t('marketing.waHub.groupsHint')}</Text>
      {account ? (
        <>
          {connected.length > 1 ? (
            <OptionPicker
              label={t('marketing.waHub.account')}
              value={account.id}
              options={connected.map((entry) => ({
                value: entry.id,
                label: waAccountLabel(entry, t('crmWaGen.accounts.unnamed')),
              }))}
              onChange={setPicked}
              testID="wa-groups-account"
            />
          ) : null}
          <GroupList key={account.id} account={account} />
        </>
      ) : (
        <StatusBox
          tone="warning"
          message={t('marketing.waHub.noAccount')}
          testID="wa-groups-no-account"
        />
      )}
    </YStack>
  );
}
