import { lazy, Suspense, useState } from 'react';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import LiveEventDetail from './LiveEventDetail';
import LiveEventList from './LiveEventList';
import LivePage from './LivePage';
import LiveSheet from './LiveSheet';
import LiveSupportButton from './LiveSupportButton';
import LiveTicketBody from './LiveTicketBody';
import { livePlace, ROLE_META, venueNames, type LiveRoleGroup } from './liveRoleGroups';

// The scanner brings the host's pod tools with it; only a host who taps their card loads them.
const HostScanner = lazy(() => import('./HostScanner'));

interface Props {
  group: LiveRoleGroup;
  onClose: () => void;
  /** Reads the counts again, after a scan. */
  reload: () => void;
}

/**
 * What a live card opens. One pod opens straight away; several are listed first.
 * The host's pod opens on the ticket scanner, the guest's on a sheet, the venue's
 * and the club admin's on a screen of their own.
 */
export default function LiveRoleSheets({ group, onClose, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const { role, pods } = group;
  const single = pods.length === 1;
  // Held by id from the start: a pod that ends must not be swapped for another under the reader.
  const [podId, setPodId] = useState(() => (single ? pods[0].pod_id : null));
  const pod = pods.find((item) => item.pod_id === podId);
  const label = t(ROLE_META[role].labelKey);

  if (pod && role === 'host') {
    return (
      <Suspense fallback={null}>
        <HostScanner
          pod={pod}
          onScanned={reload}
          onClose={() => {
            onClose();
            reload();
          }}
        />
      </Suspense>
    );
  }

  if (role === 'ticket') {
    const host = pod?.host ? t('mweb.liveRoles.hostNamed', { vars: { name: pod.host.name } }) : '';
    return (
      <LiveSheet
        title={pod ? pod.title : label}
        subtitle={pod ? [formatTime(pod.starts_at), livePlace(pod), host].filter(Boolean).join(' · ') : undefined}
        onClose={onClose}
      >
        {pod ? <LiveTicketBody pod={pod} /> : <LiveEventList role={role} pods={pods} onPick={setPodId} />}
      </LiveSheet>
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
        title={single ? label : t('mweb.liveRoles.eventsNowTitle', { vars: { count: pods.length } })}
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
      <LiveSupportButton pod={pod} />
    </LivePage>
  );
}
