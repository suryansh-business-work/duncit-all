import { useCallback, useMemo, type ReactElement } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import { accountNames } from '@/features/wa/accounts';
import type { WaAccount, WaRef } from '@/features/wa/types';
import { communityColumns } from '@/features/whatsapp-generator/columns';
import type { CommunityRowData } from '@/features/whatsapp-generator/types';
import { useCommunities } from '@/features/whatsapp-generator/useGroups';
import { useReloadRef, type ReloadRef } from '@/hooks/useReloadRef';
import { useTranslation } from '@/hooks/useTranslation';
import { WaListControls } from '@/screens/wa/WaListControls';
import { BrowserList } from './BrowserList';

interface Props {
  /** The number of the account shown; '' for all of them. */
  account: string;
  accounts: readonly WaAccount[];
  onOpenCommunity: (community: WaRef) => void;
  top: ReactElement;
  reloadRef: ReloadRef;
}

interface RowProps {
  row: CommunityRowData;
  /** The linked accounts that can see it, in words. */
  accounts: string;
  onOpen: () => void;
}

function CommunityRow({ row, accounts, onOpen }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const facts = [
    `${t('crmWaGen.communities.colGroups')}: ${row.groups_count}`,
    `${t('crmWaGen.communities.colMembers')}: ${row.members_count}`,
  ];
  if (accounts) facts.push(`${t('crmWaGen.accounts.column')}: ${accounts}`);
  return (
    <XStack
      {...SURFACE}
      role="button"
      aria-label={row.name}
      onPress={onOpen}
      pressStyle={{ backgroundColor: '$soft' }}
      alignItems="center"
      gap="$2"
      testID={`wa-community-${row.id}`}
    >
      <YStack flex={1} gap="$1">
        <Text fontWeight="700">{row.name || t('crmApp.common.dash')}</Text>
        <Text color="$muted" fontSize="$2">
          {facts.join(' · ')}
        </Text>
      </YStack>
      <MaterialIcons name="chevron-right" size={MOBILE.icon} color={theme.muted?.val} />
    </XStack>
  );
}

/** Every community; a row opens its groups. */
export function CommunitiesTab({
  account,
  accounts,
  onOpenCommunity,
  top,
  reloadRef,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const communities = useCommunities(account);
  const { list } = communities;
  const columns = useMemo(() => communityColumns(t, accounts), [t, accounts]);
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, 'crm-app/WhatsAppCommunities', 'reload'),
    [refresh],
  );
  useReloadRef(reloadRef, reload);
  return (
    <BrowserList
      list={list}
      controls={
        <WaListControls
          id="crm-wa-communities"
          label={t('crmWaGen.communities.table')}
          columns={columns}
          state={communities}
          searchPlaceholder={t('crmWaGen.communities.search')}
          testID="wa-communities"
        />
      }
      empty={t('crmWaGen.communities.empty')}
      top={top}
      tools={
        <Text color="$muted" fontSize="$2">
          {t('crmWaGen.communities.hint')}
        </Text>
      }
      renderRow={(row) => (
        <CommunityRow
          row={row}
          accounts={accountNames(row.accounts, accounts)}
          onOpen={() => onOpenCommunity({ jid: row.community_jid, name: row.name })}
        />
      )}
    />
  );
}
