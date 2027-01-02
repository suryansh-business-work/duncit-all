import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { DuncitDialog } from '@/components/DuncitDialog';
import { TicketScanDialog } from '@/components/host-manage/ticket-scan';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { livePlace, venueNames, type LiveRoleGroup } from '@/utils/live-roles';

import { HostScanDetails } from './HostScanDetails';
import { LiveEventDetail } from './LiveEventDetail';
import { LiveEventList } from './LiveEventList';
import { LivePage } from './LivePage';
import { LiveSupportButton } from './LiveSupportButton';
import { LiveTicketBody } from './LiveTicketBody';
import { ROLE_META } from './liveRoleMeta';

interface Props {
  group: LiveRoleGroup;
  onClose: () => void;
  /** Reads the counts again, after a scan. */
  refetch: () => void;
}

/**
 * What a live card opens. One pod opens straight away; several are listed first.
 * The host's pod opens on the ticket scanner, the guest's on a sheet, the venue's
 * and the club admin's on a screen of their own.
 */
export function LiveRoleSheets({ group, onClose, refetch }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { role, pods } = group;
  const single = pods.length === 1;
  // Held by id from the start: a pod that ends must not be swapped for another under the reader.
  const [podId, setPodId] = useState(() => (single ? pods[0]!.pod_id : null));
  const pod = pods.find((p) => p.pod_id === podId);
  const label = t(ROLE_META[role].labelKey);

  // One identity per pod: the scanner starts over whenever its pod object changes.
  const id = pod?.pod_id;
  const title = pod?.title;
  const scanTarget = useMemo(
    () => (role === 'host' && id ? { id, pod_title: String(title) } : null),
    [role, id, title],
  );

  /** Every way out of a sheet closes it first, so it is not left over the next screen. */
  const leave = (go: () => void) => {
    onClose();
    go();
  };
  const support = () =>
    leave(() => navigation.navigate('SupportTickets', { podId: id, podTitle: title }));

  if (pod && scanTarget) {
    return (
      <TicketScanDialog
        pod={scanTarget}
        onClose={() => {
          onClose();
          refetch();
        }}
        onOpenProfile={(userId) => leave(() => navigation.navigate('PublicProfile', { userId }))}
        details={<HostScanDetails pod={pod} onSupport={support} />}
        onScanned={refetch}
      />
    );
  }

  if (role === 'ticket') {
    const host = pod?.host ? t('mweb.liveRoles.hostNamed', { vars: { name: pod.host.name } }) : '';
    return (
      <DuncitDialog
        open
        onClose={onClose}
        testID="live-sheet"
        title={pod ? pod.title : label}
        subtitle={
          pod
            ? [formatTime(pod.starts_at), livePlace(pod), host].filter(Boolean).join(' · ')
            : undefined
        }
        closeLabel={t('mweb.common.close')}
      >
        {pod ? (
          <LiveTicketBody
            pod={pod}
            onSupport={support}
            onHistory={(membershipId) =>
              leave(() =>
                membershipId
                  ? navigation.navigate('PodHistoryDetails', { membershipId })
                  : navigation.navigate('PodHistory'),
              )
            }
          />
        ) : (
          <LiveEventList role={role} pods={pods} onPick={setPodId} />
        )}
      </DuncitDialog>
    );
  }

  if (!pod) {
    const where = role === 'venue' ? venueNames(pods).join(' · ') : '';
    // A lone leftover is headed by the role itself, so it is not said twice.
    const mine = single ? '' : label;
    const whose = role === 'clubAdmin' ? t('mweb.liveRoles.yourClubs') : mine;
    return (
      <LivePage
        // One left, after the pod being read ended: no count to announce.
        title={
          single ? label : t('mweb.liveRoles.eventsNowTitle', { vars: { count: pods.length } })
        }
        subtitle={where || whose}
        backLabel={t('mweb.liveRoles.homeBack')}
        onBack={onClose}
      >
        <LiveEventList role={role} pods={pods} onPick={setPodId} />
      </LivePage>
    );
  }

  // Only the venue and the club admin reach here: a host's pod is on the scanner.
  const when = pod.ends_at
    ? t('mweb.liveRoles.endsAt', { vars: { time: formatTime(pod.ends_at) } })
    : formatTime(pod.starts_at);
  return (
    <LivePage
      title={pod.title}
      subtitle={[pod.space_name || pod.venue_name, when].filter(Boolean).join(' · ')}
      backLabel={t(single ? 'mweb.liveRoles.homeBack' : 'mweb.liveRoles.allEvents')}
      onBack={single ? onClose : () => setPodId(null)}
    >
      <LiveEventDetail role={role === 'venue' ? 'venue' : 'clubAdmin'} pod={pod} />
      <LiveSupportButton onPress={support} />
    </LivePage>
  );
}
