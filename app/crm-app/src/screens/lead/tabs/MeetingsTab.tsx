import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StateView } from '@/components/StateView';
import { useMeetingList } from '@/features/notetaker/useMeetingList';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MeetingRow } from '@/screens/notetaker/MeetingRow';
import { DetailCard } from './parts/DetailCard';
import type { LeadTabProps } from './parts/tabTypes';

const SCOPE = 'crm-app/LeadMeetingsTab';

function LeadMeetings({ id }: Readonly<{ id: string }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const list = useMeetingList({
    leadId: id,
    fallbackError: t('notetaker.common.loadFailed'),
    scope: SCOPE,
  });
  const retry = () => void list.refresh();
  if (list.rows.length === 0) {
    return (
      <StateView
        inline
        loading={list.loading}
        error={list.error}
        empty={t('notetaker.linked.empty')}
        emptyIcon="event-note"
        onRetry={retry}
      />
    );
  }
  return (
    <YStack gap="$2" testID="lead-meetings">
      {list.rows.map((row) => (
        <MeetingRow
          key={row.id}
          row={row}
          onOpen={() => navigation.navigate('NotetakerMeeting', { id: row.id })}
        />
      ))}
      {list.hasMore || list.loading || list.error ? (
        <StateView inline loading={list.loading} error={list.error} onRetry={retry} />
      ) : null}
      {list.hasMore && !list.loading ? (
        <DuncitButton
          label={t('crmApp.leads.loadMore')}
          onPress={list.loadMore}
          variant="ghost"
          size="sm"
          testID="lead-meetings-more"
        />
      ) : null}
    </YStack>
  );
}

/**
 * The portal's Meetings tab on a lead: the note taker meetings about it,
 * newest first, and Send note taker with the lead filled in.
 */
export function MeetingsTab({ kind, id, lead }: Readonly<LeadTabProps>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  return (
    <DetailCard
      title={t('notetaker.linked.title')}
      subtitle={t('notetaker.linked.subtitle', { vars: { label: lead.name } })}
      icon="event-note"
      action={
        <DuncitButton
          label={t('notetaker.linked.send')}
          onPress={() =>
            navigation.navigate('NotetakerSchedule', { lead: { kind, id, label: lead.name } })
          }
          size="sm"
          testID="lead-meetings-send"
        />
      }
      testID="lead-meetings-tab"
    >
      <ErrorBoundary route="LeadMeetingsTab">
        <LeadMeetings id={id} />
      </ErrorBoundary>
    </DetailCard>
  );
}
