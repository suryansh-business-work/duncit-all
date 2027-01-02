import { useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import {
  hostRequestPrefill,
  venueRequestsChanged,
  type HostVenueRequestUpdate,
} from '@duncit/utils';

import { PodResubmitDialog } from '@/components/host-manage/PodResubmitDialog';
import type { HostPodForResubmit } from '@/components/host-manage/pod-resubmit.form';
import { VenueChatResubmitPodDocument } from '@/graphql/venue-chat';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { useVenueToastStore } from '@/stores/venue-toast.store';
import { toErrorMessage } from '@/utils/errors';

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
export function HostQuickResubmit({
  podId,
  update,
  excludeVenueId,
  note,
  onClose,
  onSent,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const countered = update?.kind === 'COUNTERED';
  const { release, released } = useReleaseCounter(podId, countered);
  const [pod, setPod] = useState<HostPodForResubmit | null>(null);
  const failedText = t('mweb.hostRequestToast.loadFailed');
  // The latest close, so a parent re-render never re-reads the pod.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    let active = true;
    const fail = (message: string) => {
      useVenueToastStore.getState().showNotice({ tone: 'warning', text: message });
      close.current();
    };
    graphqlRequest(VenueChatResubmitPodDocument, { podId }, { auth: true })
      .then((res) => {
        if (!active) return;
        if (res.pod) setPod(res.pod);
        else fail(failedText);
      })
      .catch((error: unknown) => {
        if (!active) return;
        logs.mobileApp.warn('hostRequestToast', 'loadPod', { podId, error });
        fail(toErrorMessage(error, failedText));
      });
    return () => {
      active = false;
    };
  }, [podId, failedText]);

  const hint = () => {
    if (released) return t('mweb.hostRequestToast.counterReleased');
    if (countered) {
      return t('mweb.hostRequestToast.rejectFirstNote', { vars: { venue: update.venue_name } });
    }
    return note ?? t('mweb.hostRequestToast.quickHint');
  };

  return (
    <PodResubmitDialog
      pod={pod}
      offerPrefill={hostRequestPrefill(update)}
      onClose={onClose}
      onSaved={() => {
        venueRequestsChanged();
        useVenueToastStore
          .getState()
          .showNotice({ tone: 'success', text: t('mweb.hostRequestToast.sent') });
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
  );
}
