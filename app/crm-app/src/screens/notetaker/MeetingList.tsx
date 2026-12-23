import type { ReactElement } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import { usePullRefresh } from '@/components/list-controls/usePullRefresh';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useMeetingList } from '@/features/notetaker/useMeetingList';
import type { NotetakerBucket } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MeetingRow } from './MeetingRow';

interface Props {
  /** One tab of the console's meetings; left out for a lead's meetings. */
  bucket?: NotetakerBucket;
  /** Only this lead's meetings. */
  leadId?: string;
  /** What the list says when it has no meeting. */
  empty: string;
  /** What sits above the meetings (the banner, the calendar, the tabs). */
  header?: ReactElement;
  scope: string;
  testID: string;
}

/**
 * Meetings, newest first: pull to read again, scroll to the end for the next
 * page, tap to open one. Give it a new `key` for another tab or lead.
 */
export function MeetingList({ bucket, leadId, empty, header, scope, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const list = useMeetingList({
    bucket,
    leadId,
    fallbackError: t('notetaker.common.loadFailed'),
    scope,
  });
  const pull = usePullRefresh(list.refresh, scope);
  const retry = () => void list.refresh();
  return (
    <FlatList
      data={list.rows}
      keyExtractor={(row) => row.id}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      {...pull}
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
      testID={testID}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <MeetingRow
          row={item}
          onOpen={() => navigation.navigate('NotetakerMeeting', { id: item.id })}
        />
      )}
      ListEmptyComponent={
        <StateView
          loading={list.loading}
          error={list.error}
          empty={empty}
          emptyIcon="event-note"
          onRetry={retry}
        />
      }
      ListFooterComponent={
        list.rows.length > 0 ? (
          <StateView loading={list.loading} error={list.error} onRetry={retry} inline />
        ) : null
      }
    />
  );
}
