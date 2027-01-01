import { ambientDateFormatter } from '@duncit/app-settings';
import { podSeatsTaken, seatFill } from '@duncit/utils';
import type { useTranslation } from '../../i18n/useTranslation';
import type { CardPod } from '../../utils/cardTypes';
import { podCardText } from '../../utils/podCardText';
import type { ProfilePodsKind } from './ProfilePodsPanel';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A pod as a profile tab's query returns it. */
export interface ProfilePod extends CardPod {
  host_names?: string[] | null;
}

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

/** The words of a pod on a profile tab. Native twin: utils/profile-pod-text. */
export function profilePodText(
  pod: ProfilePod,
  kind: ProfilePodsKind,
  format: (amount: number) => string,
  t: Translate,
): ProfilePodText {
  const card = podCardText(pod, format, t);
  const hosted = kind === 'hosted';
  const taken = podSeatsTaken(pod);
  const total = pod.no_of_spots ?? 0;
  const seats =
    total > 0
      ? t('mweb.profile.seatsOf', { vars: { taken, total } })
      : t('mweb.profile.seatsJoined', { count: taken });
  const names = pod.host_names?.join(', ') ?? '';
  const hostedBy = names ? t('mweb.profile.podHostedBy', { vars: { names } }) : '';
  const place = [pod.place_label, pod.place_detail].filter(Boolean).join(' · ');
  return {
    when: [ambientDateFormatter().formatDateTime(pod.pod_date_time), place].filter(Boolean).join(' · '),
    who: hosted ? seats : hostedBy,
    price: card.priceText,
    fill: hosted && total > 0 ? seatFill(taken, total) : null,
    label: card.label,
  };
}
