import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { formatDate } from '@duncit/datetime';
import { NEARBY_TYPE_KEY } from '@duncit/utils';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import type { NearbyShortlist } from '@/features/nearby/nearbyTypes';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import {
  CrmAppDeleteNearbyShortlistDocument,
  CrmAppNearbyShortlistsDocument,
} from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from '../strategic/ActionNotice';
import { TabIconButton } from '../TabIconButton';
import { TabSheet } from '../TabSheet';

interface CardProps {
  list: NearbyShortlist;
  /** Absent for somebody who may only read. */
  onRemove?: () => void;
}

/** One shortlist: its name, who made it and who is on it. */
function ShortlistCard({ list, onRemove }: Readonly<CardProps>) {
  const { t } = useTranslation();
  const { id, name, note, created_by, created_at, records } = list;
  return (
    <YStack {...SURFACE} gap="$1" testID={`shortlist-${id}`}>
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="700">
          {name}
        </Text>
        {onRemove ? (
          <TabIconButton
            icon="delete"
            label={t('strategic.shortlist.remove', { vars: { name } })}
            onPress={onRemove}
            testID={`shortlist-remove-${id}`}
          />
        ) : null}
      </XStack>
      <Text color="$muted" fontSize="$2">
        {t('strategic.shortlist.by', { vars: { name: created_by, date: formatDate(created_at) } })}
      </Text>
      {note ? <Text>{note}</Text> : null}
      {records.map((record) => (
        <Text key={record.id} fontSize="$3">
          {`${record.name} (${t(NEARBY_TYPE_KEY[record.entity_type])})`}
        </Text>
      ))}
    </YStack>
  );
}

interface Props {
  anchorId: string;
  canManage: boolean;
  onClose: () => void;
}

/** Everybody picked out around this lead, by shortlist. Deleting one leaves the partners on it alone. */
export function ShortlistsSheet({ anchorId, canManage, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const action = useStrategicAction();
  const query = useGqlQuery(CrmAppNearbyShortlistsDocument, { anchor_id: anchorId });
  const [dropping, setDropping] = useState<NearbyShortlist | null>(null);
  const lists = query.data?.strategicNearbyShortlists;

  const drop = async ({ id }: NearbyShortlist) => {
    await action.act('remove', async () => {
      await gqlRequest(CrmAppDeleteNearbyShortlistDocument, { id });
      await query.refetch();
      return { message: t('strategic.shortlist.removed'), tone: 'success' };
    });
    setDropping(null);
  };

  return (
    <TabSheet
      open
      title={t('strategic.shortlist.title')}
      onClose={onClose}
      testID="nearby-shortlists-sheet"
    >
      <ActionNotice action={action} testID="nearby-shortlists-notice" />
      {lists?.map((list) => (
        <ShortlistCard
          key={list.id}
          list={list}
          onRemove={canManage ? () => setDropping(list) : undefined}
        />
      ))}
      <StateView
        inline
        loading={query.loading && !lists}
        error={query.error}
        empty={lists?.length === 0 ? t('strategic.shortlist.empty') : null}
        emptyIcon="bookmarks"
        onRetry={query.refetch}
      />
      {dropping ? (
        <ConfirmDialog
          open
          danger
          title={t('strategic.shortlist.removeTitle')}
          message={t('strategic.shortlist.removeBody')}
          confirmLabel={t('strategic.shortlist.remove', { vars: { name: dropping.name } })}
          cancelLabel={t('strategic.cancel')}
          busy={action.busy !== null}
          onConfirm={() => drop(dropping)}
          onCancel={() => setDropping(null)}
          testID="shortlist-drop"
        />
      ) : null}
    </TabSheet>
  );
}
