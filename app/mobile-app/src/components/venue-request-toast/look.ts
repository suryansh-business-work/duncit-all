import type { ComponentProps } from 'react';
import type { MaterialIcons } from '@expo/vector-icons';
import type { WaitingVenueRequest } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

export type ToastTone = 'primary' | 'warning' | 'danger';

/** What the card says and shows; the venue's requests and the host's updates share one card. */
export interface ToastLook<Row extends WaitingVenueRequest = WaitingVenueRequest> {
  testId: string;
  region: string;
  listLabel: string;
  action: string;
  caption: string;
  tone: ToastTone;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  /** A list row's accessible name. */
  openLabel: (request: Row) => string;
  /** A list row's second line, before its date. */
  rowNote: (request: Row) => string;
}

/** The venue owner's card. mWeb twin: useVenueLook. */
export function useVenueLook(): ToastLook {
  const { t } = useTranslation();
  return {
    testId: 'venue-request-toast',
    region: t('mweb.venueRequestToast.region'),
    listLabel: t('mweb.venueRequestToast.listLabel'),
    action: t('mweb.venueRequestToast.viewDetails'),
    caption: t('mweb.venueRequestToast.autoCancel'),
    tone: 'primary',
    icon: 'event-available',
    openLabel: (request) =>
      t('mweb.venueRequestToast.open', {
        vars: { pod: request.pod_title, venue: request.venue_name },
      }),
    rowNote: (request) => request.pod_title,
  };
}
