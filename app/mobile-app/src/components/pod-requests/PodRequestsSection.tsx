import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { GroupLabel } from '@/components/host-manage/GroupLabel';
import { PillTabs, type PillTab } from '@/components/PillTabs';
import { PartnerSide } from '@/generated/graphql/graphql';
import { usePodRequests } from '@/hooks/usePodRequests';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { PodRequestList } from './PodRequestList';
import { RespondButtons } from './RespondButtons';

type RequestsTab = 'requests' | 'accepted';

interface Props {
  side: PartnerSide;
  /** Venue Studio narrows to the venue its switcher has selected. */
  venueId?: string | null;
}

/**
 * Host Studio's "Pod Requests from Venues" and Venue Studio's "Pod Requests
 * from Hosts": what the other side sent (Requests, answered inline), what this
 * side accepted (through to the pod), what this side sent, and the door to
 * the nearby search. One component, the side decides the words. mWeb twin:
 * pod-requests/PodRequestsSection.
 */
export function PodRequestsSection({ side, venueId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isHost = side === PartnerSide.Host;
  const [tab, setTab] = useState<RequestsTab>('requests');
  const { incoming, accepted, sent, isLoading, error, actions } = usePodRequests(side, venueId);

  const tabs: PillTab<RequestsTab>[] = [
    { key: 'requests', labelKey: 'podRequests.tabRequests' },
    {
      key: 'accepted',
      labelKey: isHost ? 'podRequests.tabVenueAccepted' : 'podRequests.tabHostAccepted',
    },
  ];
  const answer = async (id: string, accept: boolean) => {
    if ((await actions.respond(id, accept)) && accept) setTab('accepted');
  };
  const searchLabel = isHost
    ? t('podRequests.searchVenuesTitle')
    : t('podRequests.searchHostsTitle');
  const problem = error ?? actions.error;

  return (
    <YStack gap={12} testID={`pod-requests-section-${side.toLowerCase()}`}>
      <PillTabs
        underline
        tabs={tabs}
        value={tab}
        onChange={setTab}
        ariaLabel={t('mweb.studioNav.podRequests')}
        testIDPrefix="pod-requests-tab"
      />
      <YStack testID="pod-requests-title">
        <GroupLabel
          text={isHost ? t('podRequests.fromVenuesTitle') : t('podRequests.fromHostsTitle')}
        />
      </YStack>
      {problem ? (
        <Text role="alert" testID="pod-requests-error" fontSize={13} color="$danger">
          {problem}
        </Text>
      ) : null}
      {isLoading ? (
        <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
      ) : null}
      {!isLoading && tab === 'requests' ? (
        <PodRequestList
          requests={incoming}
          emptyText={t('podRequests.emptyIncoming')}
          testID="pod-requests-incoming"
          renderActions={(request) => (
            <RespondButtons
              acceptLabel={t('podRequests.accept')}
              declineLabel={t('podRequests.decline')}
              busy={actions.busy}
              onAnswer={(accept) => fireAndForget(answer(request.id, accept))}
              testID={`pod-request-respond-${request.id}`}
            />
          )}
        />
      ) : null}
      {!isLoading && tab === 'accepted' ? (
        <PodRequestList
          requests={accepted}
          emptyText={t('podRequests.emptyAccepted')}
          testID="pod-requests-accepted"
        />
      ) : null}
      <YStack testID="pod-requests-sent-title">
        <GroupLabel
          text={`${t(isHost ? 'podRequests.sentToVenuesTitle' : 'podRequests.sentToHostsTitle')} (${sent.length})`}
        />
      </YStack>
      {isLoading ? null : (
        <PodRequestList
          requests={sent}
          emptyText={t('podRequests.emptySent')}
          testID="pod-requests-sent"
        />
      )}
      <DuncitButton
        testID="pod-requests-search"
        label={searchLabel}
        variant="outline"
        icon={<MaterialIcons name="search" size={18} color={primary} />}
        onPress={() => navigation.navigate(isHost ? 'NearbyVenues' : 'NearbyHosts')}
      />
    </YStack>
  );
}
