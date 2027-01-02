import {
  hostRequestTone,
  type HostRequestTone,
  type HostVenueRequestRow,
  type WaitingRow,
} from '@duncit/utils';

import type { ToastLook } from '@/components/venue-request-toast/look';
import { useTranslation } from '@/hooks/useTranslation';

export type HostRow = WaitingRow<HostVenueRequestRow>;

const TONES = {
  countered: { tone: 'warning', icon: 'swap-horiz' },
  rejected: { tone: 'danger', icon: 'event-busy' },
  expired: { tone: 'warning', icon: 'timer-off' },
} as const;

/** The card's title, caption and action for each of the three things a host hears. */
const COPY: Record<
  HostRequestTone,
  { title: string; caption: string; action: string; tag: string }
> = {
  countered: {
    title: 'mweb.hostRequestToast.titleCountered',
    caption: 'mweb.hostRequestToast.captionCountered',
    action: 'mweb.hostRequestToast.actionCountered',
    tag: 'mweb.hostRequestToast.tagCountered',
  },
  rejected: {
    title: 'mweb.hostRequestToast.titleRejected',
    caption: 'mweb.hostRequestToast.captionRejected',
    action: 'mweb.hostRequestToast.actionDeclined',
    tag: 'mweb.hostRequestToast.tagRejected',
  },
  expired: {
    title: 'mweb.hostRequestToast.titleExpired',
    caption: 'mweb.hostRequestToast.captionExpired',
    action: 'mweb.hostRequestToast.actionDeclined',
    tag: 'mweb.hostRequestToast.tagExpired',
  },
};

/** A rejected own venue is answered by fixing it, not by choosing another venue partner. */
const OWN_COPY = {
  title: 'mweb.hostVenue.rejectedTitle',
  caption: 'mweb.hostVenue.rejectedCaption',
  action: 'mweb.hostVenue.toastAction',
};

/** The host's card as the first (most urgent) update words it, and its title. Null with nothing to say. */
export function useHostLook(rows: HostRow[]): { look: ToastLook<HostRow>; title: string } | null {
  const { t } = useTranslation();
  const [first] = rows;
  if (!first) return null;
  const key = hostRequestTone(first.kind);
  const copy = first.own_venue ? OWN_COPY : COPY[key];
  const look: ToastLook<HostRow> = {
    ...TONES[key],
    testId: 'host-request-toast',
    region: t('mweb.hostRequestToast.region'),
    listLabel: t('mweb.hostRequestToast.listLabel'),
    action: t(copy.action),
    caption: t(copy.caption),
    openLabel: (row) =>
      t('mweb.hostRequestToast.open', { vars: { pod: row.pod_title, venue: row.venue_name } }),
    rowNote: (row) => `${t(COPY[hostRequestTone(row.kind)].tag)} · ${row.pod_title}`,
  };
  const title =
    rows.length === 1
      ? t(copy.title)
      : t('mweb.hostRequestToast.titleMany', { vars: { count: rows.length } });
  return { look, title };
}
