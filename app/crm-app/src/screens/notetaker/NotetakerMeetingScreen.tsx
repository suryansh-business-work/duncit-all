import { useCallback, useLayoutEffect } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { LIVE_POLL_MS, shouldPoll } from '@/features/notetaker/meetingRules';
import { CrmAppNotetakerMeetingDocument } from '@/graphql/notetaker';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { MeetingBody } from './meeting/MeetingBody';

const SCOPE = 'crm-app/NotetakerMeeting';

/**
 * One meeting the CRM note taker was sent to. While the bot is in the call,
 * the audio is transcribed or the notes are written, it is read again every
 * five seconds, so Waiting for admission turns into Recording on its own.
 */
export function NotetakerMeetingScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'NotetakerMeeting'>>();
  const query = useGqlQuery(
    CrmAppNotetakerMeetingDocument,
    { id: params.id },
    { fallbackError: t('notetaker.common.loadFailed') },
  );
  const meeting = query.data?.notetakerMeeting;
  const { refetch } = query;
  const reload = useCallback(
    () => fireAndForget(refetch(), logs.crmApp, SCOPE, 'refetch'),
    [refetch],
  );
  usePoll(refetch, LIVE_POLL_MS, meeting ? shouldPoll(meeting) : false, SCOPE);

  useLayoutEffect(() => {
    if (meeting) navigation.setOptions({ title: meeting.title });
  }, [navigation, meeting]);

  if (!meeting) {
    return (
      <YStack flex={1} backgroundColor="$background" padding="$4">
        <StateView loading={query.loading} error={query.error} onRetry={reload} />
      </YStack>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: MOBILE.gutter, paddingBottom: MOBILE.gutter * 2 }}
      testID="notetaker-meeting"
    >
      <MeetingBody meeting={meeting} onChanged={reload} onDeleted={() => navigation.goBack()} />
    </ScrollView>
  );
}
