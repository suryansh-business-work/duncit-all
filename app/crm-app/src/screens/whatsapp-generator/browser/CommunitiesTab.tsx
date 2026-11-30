import { useCallback, type ReactElement } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { SURFACE } from '@/components/surface';
import { MOBILE } from '@/constants/design';
import type { WaRef } from '@/features/wa/types';
import type { CommunityRowData } from '@/features/whatsapp-generator/types';
import { useCommunities } from '@/features/whatsapp-generator/useGroups';
import { useReloadRef, type ReloadRef } from '@/hooks/useReloadRef';
import { useTranslation } from '@/hooks/useTranslation';
import { BrowserList } from './BrowserList';

interface Props {
  onOpenCommunity: (community: WaRef) => void;
  top: ReactElement;
  reloadRef: ReloadRef;
}

function CommunityRow({ row, onOpen }: Readonly<{ row: CommunityRowData; onOpen: () => void }>) {
  const { t } = useTranslation();
  const theme = useTheme();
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
          {[
            `${t('crmWaGen.communities.colGroups')}: ${row.groups_count}`,
            `${t('crmWaGen.communities.colMembers')}: ${row.members_count}`,
          ].join(' · ')}
        </Text>
      </YStack>
      <MaterialIcons name="chevron-right" size={MOBILE.icon} color={theme.muted?.val} />
    </XStack>
  );
}

/** Every community; a row opens its groups. */
export function CommunitiesTab({ onOpenCommunity, top, reloadRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const { search, setSearch, list } = useCommunities();
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, 'crm-app/WhatsAppCommunities', 'reload'),
    [refresh],
  );
  useReloadRef(reloadRef, reload);
  return (
    <BrowserList
      list={list}
      search={search}
      onSearch={setSearch}
      searchLabel={t('crmWaGen.communities.search')}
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
          onOpen={() => onOpenCommunity({ jid: row.community_jid, name: row.name })}
        />
      )}
    />
  );
}
