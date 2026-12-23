import { useCallback, useRef, useState } from 'react';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { TabBar } from '@/components/TabBar';
import { NOTETAKER_BUCKETS } from '@/features/notetaker/meetingRules';
import type { NotetakerBucket } from '@/generated/graphql/graphql';
import { CrmAppNotetakerAvailabilityDocument } from '@/graphql/notetaker';
import { RefreshSignal, useRefreshSignal } from '@/hooks/refreshSignal';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';
import { CalendarCard } from './CalendarCard';
import { MeetingList } from './MeetingList';

const SCOPE = 'crm-app/Notetaker';

/** The portal's tab names (literal keys, so the localization gate sees them). */
const TAB_LABEL: Record<NotetakerBucket, (t: Translate) => string> = {
  UPCOMING: (t) => t('notetaker.bucket.UPCOMING'),
  LIVE: (t) => t('notetaker.bucket.LIVE'),
  COMPLETED: (t) => t('notetaker.bucket.COMPLETED'),
  FAILED: (t) => t('notetaker.bucket.FAILED'),
};

/**
 * CRM › Note Taker: the meetings the CRM bot was sent to, on the portal's four
 * tabs (Live is read again every five seconds), with Join now and Schedule,
 * the Google Calendar card, and why the bot is off when it is.
 */
export function NotetakerScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'Notetaker'>>();
  const [bucket, setBucket] = useState<NotetakerBucket>(params?.tab ?? 'UPCOMING');
  /** Bumped when the list may be out of date: back on this screen, or the calendar added meetings. */
  const [signal, refreshList] = useRefreshSignal();
  const shown = useRef(false);
  const availability = useGqlQuery(
    CrmAppNotetakerAvailabilityDocument,
    { source: 'CRM' },
    { fallbackError: t('notetaker.common.loadFailed') },
  );
  const info = availability.data?.notetakerAvailability;
  const enabled = info?.enabled ?? false;
  const { refetch } = availability;
  const reload = useCallback(() => {
    void refetch();
    refreshList();
  }, [refetch, refreshList]);
  // Back from a meeting or the schedule screen: what changed there shows here.
  useFocusEffect(
    useCallback(() => {
      if (shown.current) reload();
      shown.current = true;
    }, [reload]),
  );

  const header = (
    <YStack gap="$3" marginBottom="$2">
      {info && !info.enabled ? (
        <YStack
          role="alert"
          backgroundColor="$warningSoft"
          borderRadius="$4"
          padding="$3"
          testID="notetaker-unavailable"
        >
          <Text>{info.reason || t('notetaker.console.off')}</Text>
        </YStack>
      ) : null}
      {availability.error ? (
        <Text color="$danger" role="alert" testID="notetaker-availability-error">
          {availability.error}
        </Text>
      ) : null}
      {info?.enabled ? (
        <Text color="$muted" fontSize="$2">
          {info.sees_all ? t('notetaker.console.seesAll') : t('notetaker.console.seesOwn')}
        </Text>
      ) : null}
      <XStack gap="$2">
        <DuncitButton
          label={t('notetaker.actions.joinNow')}
          onPress={() => navigation.navigate('NotetakerSchedule', { joinNow: true })}
          disabled={!enabled}
          variant="outline"
          testID="notetaker-join-now"
        />
        <DuncitButton
          label={t('notetaker.actions.schedule')}
          onPress={() => navigation.navigate('NotetakerSchedule')}
          disabled={!enabled}
          testID="notetaker-schedule"
        />
      </XStack>
      {info?.enabled ? <CalendarCard availability={info} onChanged={reload} /> : null}
      <TabBar
        tabs={NOTETAKER_BUCKETS.map((key) => ({ key, label: TAB_LABEL[key](t) }))}
        active={bucket}
        onChange={setBucket}
        testID="notetaker-tab"
      />
    </YStack>
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      <RefreshSignal.Provider value={signal}>
        <MeetingList
          key={bucket}
          bucket={bucket}
          empty={t('notetaker.table.empty')}
          header={header}
          scope={SCOPE}
          testID="notetaker-meetings"
        />
      </RefreshSignal.Provider>
    </YStack>
  );
}
