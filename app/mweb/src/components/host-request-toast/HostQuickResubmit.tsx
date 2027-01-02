import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { PodResubmitDialog } from '@duncit/host-pod-actions';
import { logs } from '@duncit/logs';
import { hostRequestPrefill, parseApiError, venueRequestsChanged, type HostVenueRequestUpdate } from '@duncit/utils';

import HostPodActionsBridge from '../../pages/host-manage-page/HostPodActionsBridge';
import { useTranslation } from '../../i18n/useTranslation';
import { notifyError, notifySuccess } from '../notify';
import { HOST_REREQUEST_POD } from './queries';
import { useReleaseCounter } from './useReleaseCounter';

interface Props {
  podId: string;
  /** The update being answered; null for a request that ended before they were recorded. */
  update: HostVenueRequestUpdate | null;
  /** The venue that said no or countered: not offered again. */
  excludeVenueId?: string;
  /** Replaces the usual hint, where there is no earlier offer to speak of. */
  note?: string;
  onClose: () => void;
  onSent: () => void;
}

/** "Choose a different venue" in fast mode: the resubmit sheet, filled from the last request. */
export default function HostQuickResubmit({ podId, update, excludeVenueId, note, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const countered = update?.kind === 'COUNTERED';
  const { release, released } = useReleaseCounter(podId, countered);
  const { data, error } = useQuery(HOST_REREQUEST_POD, { variables: { pod_doc_id: podId }, fetchPolicy: 'network-only' });

  useEffect(() => {
    if (!error) return;
    logs.mWeb.warn('hostRequestToast', 'loadPod', { podId, error });
    notifyError(parseApiError(error, t('mweb.hostRequestToast.loadFailed')));
    onClose();
  }, [error, podId, onClose, t]);

  const hint = () => {
    if (released) return t('mweb.hostRequestToast.counterReleased');
    if (countered) return t('mweb.hostRequestToast.rejectFirstNote', { vars: { venue: update.venue_name } });
    return note ?? t('mweb.hostRequestToast.quickHint');
  };

  return (
    <HostPodActionsBridge>
      <PodResubmitDialog
        pod={data?.pod ?? null}
        offerPrefill={hostRequestPrefill(update)}
        onClose={onClose}
        onSaved={() => {
          venueRequestsChanged();
          notifySuccess(t('mweb.hostRequestToast.sent'));
          onSent();
        }}
        quick={{
          title: t('mweb.hostRequestToast.quickTitle'),
          hint: hint(),
          cta: t('mweb.hostRequestToast.quickSend'),
          moreLabel: t('mweb.hostRequestToast.moreOptions'),
          excludeVenueId,
          keepWindow: update ? { start: update.start_at, end: update.end_at } : undefined,
          beforeSend: release,
        }}
      />
    </HostPodActionsBridge>
  );
}
