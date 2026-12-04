import { useState } from 'react';
import { useNavigate } from 'react-router';
import { changeRequestMenuKey, hasVenueChat, hostPodChallengesPath, venueChatPath } from '@duncit/utils';
import { useHostPodActions } from '@duncit/host-pod-actions';
import { useRequestPodChange } from '@duncit/pod-change-requests';
import { notifySuccess } from '../../components/notify';
import PodClubAdminDialog, { type PodClubAdminTarget } from '../host-manage-page/PodClubAdminDialog';
import type { HostPodRowActions } from '../host-manage-page/hostPodRowActions';
import { useTranslation } from '../../i18n/useTranslation';
import type { HostPodsPageRow } from './queries';

/**
 * Every pod row's overflow menu, and the one set of dialogs behind it, for the
 * Host Studio's pod pages (Your Pods, Requested Pods, Draft Pods): a pod keeps
 * the same menu wherever it sits, and only one set of dialogs is mounted.
 */
export function useHostPodRowProps(onChanged: () => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { menuHandlers, dialogs } = useHostPodActions(onChanged);
  const change = useRequestPodChange({ onFiled: notifySuccess });
  const [clubAdminPod, setClubAdminPod] = useState<PodClubAdminTarget | null>(null);

  const rowProps = (pod: HostPodsPageRow): HostPodRowActions => ({
    actions: menuHandlers(pod),
    onClubAdmin: () => setClubAdminPod(pod),
    onSeeAttendance: () => navigate(`/host/pod/${pod.id}/attendance`),
    onChallenges: () => navigate(hostPodChallengesPath(pod.id)),
    onSlotRequest: () => navigate(`/host/pod-pending/${pod.id}`),
    onRequestChange: () =>
      change.open({
        podDocId: pod.id,
        role: 'HOST',
        attendeeCount: pod.seats_taken ?? 0,
      }),
    requestChangeLabel: t(changeRequestMenuKey('HOST')),
    // Only a pod booked at a venue has a thread with it.
    onChatWithVenue: hasVenueChat(pod) ? () => navigate(venueChatPath(pod.id)) : undefined,
    chatWithVenueLabel: t('mweb.venueChat.chatWithVenue'),
  });

  const overlays = (
    <>
      <PodClubAdminDialog pod={clubAdminPod} onClose={() => setClubAdminPod(null)} />
      {dialogs}
      {change.dialog}
    </>
  );

  return { rowProps, overlays };
}
