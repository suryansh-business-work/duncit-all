import { useCallback, useMemo } from 'react';
import { Text, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';

import { DuncitButton } from '@/components/DuncitButton';
import { ListControls, useServerList, type ListSort } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import { ListToolsButton } from '@/features/list-tools';
import { areaUserColumns, areaUserFields, areaUserWhy } from '@/features/nearby/areaUserFields';
import type { NearbyAreaUser } from '@/features/nearby/nearbyTypes';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { CrmAppNearbyAreaUsersDocument } from '@/graphql/strategicNearby';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { TabSheet } from '../TabSheet';

const SCOPE = 'crm-app/AreaUsersSheet';
const TABLE = 'strategicNearbyAreaUsersTable';
const MOST_BOOKINGS: ListSort = { field: 'bookings', dir: 'desc' };

function UserCard({ user }: Readonly<{ user: NearbyAreaUser }>) {
  const { t } = useTranslation();
  const place = [user.area, user.city].filter(Boolean).join(', ');
  const last = user.last_booked_at
    ? `${t('strategic.nearby.areaUsers.lastBooked')}: ${formatDateTime(user.last_booked_at)}`
    : '';
  return (
    <YStack {...SURFACE} gap="$1" testID={`area-user-${user.id}`}>
      <Text fontWeight="700">{user.name || user.username}</Text>
      {user.username ? (
        <Text color="$muted" fontSize="$2">
          {`@${user.username}`}
        </Text>
      ) : null}
      {place ? <Text fontSize="$3">{place}</Text> : null}
      <Text fontSize="$3">{areaUserWhy(t, user)}</Text>
      <Text color="$muted" fontSize="$2">
        {[`${t('strategic.nearby.areaUsers.bookings')}: ${user.bookings}`, last]
          .filter(Boolean)
          .join('. ')}
      </Text>
    </YStack>
  );
}

interface Props {
  anchorId: string;
  onClose: () => void;
}

/** Everybody the zone's user count is made of, and why each one is in it. */
export function AreaUsersSheet({ anchorId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const fetchRows = useCallback(
    async (query: TableQueryInput) => {
      const answer = await gqlRequest(CrmAppNearbyAreaUsersDocument, {
        anchor_id: anchorId,
        query,
      });
      return answer[TABLE];
    },
    [anchorId],
  );
  const fields = useMemo(() => areaUserFields(t), [t]);
  const columns = useMemo(() => areaUserColumns(t, fields), [t, fields]);
  const list = useServerList<NearbyAreaUser>({
    id: 'crm.nearby.users',
    label: t('strategic.nearby.areaUsers.title'),
    table: TABLE,
    fetchRows,
    columns,
    defaultSort: MOST_BOOKINGS,
    scope: SCOPE,
  });
  const source = {
    ...list.source,
    table: { name: TABLE, variables: { ...list.source.table?.variables, anchor_id: anchorId } },
  };
  const nothing = !list.loading && list.rows.length === 0;

  return (
    <TabSheet
      open
      title={t('strategic.nearby.areaUsers.title')}
      onClose={onClose}
      testID="nearby-users-sheet"
    >
      <Text color="$muted" fontSize="$2">
        {t('strategic.nearby.areaUsers.hint')}
      </Text>
      <ListControls
        fields={fields}
        controls={list.controls}
        searchPlaceholder={t('strategic.nearby.areaUsers.search')}
        trailing={<ListToolsButton source={source} testID="nearby-users-tools" />}
        testID="nearby-users-controls"
      />
      {list.rows.map((user) => (
        <UserCard key={user.id} user={user} />
      ))}
      <StateView
        inline
        loading={list.loading}
        error={list.error}
        empty={nothing ? t('strategic.nearby.areaUsers.empty') : null}
        emptyIcon="group"
        onRetry={list.reload}
      />
      {list.hasMore && !list.loading ? (
        <DuncitButton
          label={t('crmApp.leads.loadMore')}
          variant="outline"
          fullWidth
          onPress={list.loadMore}
          testID="nearby-users-more"
        />
      ) : null}
    </TabSheet>
  );
}
