import { podSeatsTaken, seatFill } from '@duncit/utils';

import type { PodCardPod } from '@/components/home/PodCard';
import type { Translate } from '@/i18n/fallback';
import type { ProfilePodsKind } from '@/hooks/useProfilePods';
import { appFormatter } from '@/utils/app-formatter';
import { podCardText } from '@/utils/pod-card-text';
import { podPlaceLabel } from '@/utils/pod-format';

export interface ProfilePodText {
  /** The date and time, then the place. */
  when: string;
  /** "Hosted by X" on a joined pod, the seats filled on a hosted one. */
  who: string;
  price: string;
  /** How much of the seat bar is filled, 0 to 1; null where there is no bar. */
  fill: number | null;
  /** The card's spoken name — the same as every pod card's. */
  label: string;
}

/** The words of a pod on a profile tab. mWeb twin: profile-tabs/profilePodText. */
export function profilePodText(
  pod: PodCardPod,
  kind: ProfilePodsKind,
  t: Translate,
): ProfilePodText {
  const card = podCardText(pod, t);
  const hosted = kind === 'hosted';
  const taken = podSeatsTaken(pod);
  const total = pod.no_of_spots;
  const seats =
    total > 0
      ? t('mweb.profile.seatsOf', { vars: { taken, total } })
      : t('mweb.profile.seatsJoined', { count: taken });
  const names = pod.host_names.join(', ');
  const hostedBy = names ? t('mweb.profile.podHostedBy', { vars: { names } }) : '';
  return {
    when: [appFormatter().formatDateTime(pod.pod_date_time), podPlaceLabel(pod)]
      .filter(Boolean)
      .join(' · '),
    who: hosted ? seats : hostedBy,
    price: card.priceText,
    fill: hosted && total > 0 ? seatFill(taken, total) : null,
    label: card.label,
  };
}
