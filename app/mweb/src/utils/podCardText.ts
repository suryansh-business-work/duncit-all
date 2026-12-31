import { ambientDateFormatter } from '@duncit/app-settings';
import { podPhase, podSeatsTaken } from '@duncit/utils';
import type { useTranslation } from '../i18n/useTranslation';
import { podPriceLabel } from './podPrice';
import type { CardPod } from './cardTypes';

/** This many seats or fewer read as running out. */
const FEW_LEFT = 5;

type Translate = ReturnType<typeof useTranslation>['t'];

export interface PodCardText {
  /** The ticket's date block, e.g. "03" over "Jan"; empty while the date is open. */
  day: string;
  month: string;
  /** The start time alone. */
  timeText: string;
  /** The time, then the place and the area. */
  whenText: string;
  priceText: string;
  /** "N joining now" ("N Attended" once over); empty hides it. */
  joiningText: string;
  spotsText: string;
  /** Few seats left on a pod that is still on: the count stands out. */
  fewLeft: boolean;
  /** One spoken name for the whole card, title first (2.5.3) — the same on native. */
  label: string;
}

const seatsLeftText = (left: number, t: Translate) =>
  left === 1 ? t('mweb.home.spotsLeftOne') : t('mweb.home.spotsLeftMany', { count: left });

/**
 * Every word a pod's card shows, in one place for the ticket, the club card's
 * rows and the small Previous Pods card. An over pod has no seats left to sell
 * and nobody joining: it says who actually turned up (seats scanned in) and
 * that it is completed, by the same rule that files it under Previous Pods.
 * Native twin: utils/pod-card-text.
 */
export function podCardText(
  pod: CardPod,
  format: (amount: number) => string,
  t: Translate,
  showPlace = false,
): PodCardText {
  const fmt = ambientDateFormatter();
  const taken = podSeatsTaken(pod);
  const total = pod.no_of_spots ?? 0;
  const left = total > 0 ? Math.max(0, total - taken) : 0;
  const expired = podPhase(pod.pod_date_time, pod.pod_end_date_time) === 'PREVIOUS';
  const attended = pod.attendance?.attended_seats ?? 0;

  let spotsText = left > 0 ? seatsLeftText(left, t) : `${taken}${total > 0 ? `/${total}` : ''}`;
  if (expired) spotsText = t('mweb.home.podCompleted');
  let joiningText = taken > 0 ? t('mweb.home.joiningNow', { count: taken }) : '';
  if (expired) joiningText = attended > 0 ? t('mweb.home.attendedCount', { count: attended }) : '';

  const timeText = fmt.formatTime(pod.pod_date_time);
  const priceText = podPriceLabel(pod, format, t);
  const place = showPlace ? [pod.place_label, pod.place_detail].filter(Boolean).join(' - ') : '';
  return {
    day: fmt.formatPattern(pod.pod_date_time, 'dd'),
    month: fmt.formatPattern(pod.pod_date_time, 'MMM'),
    timeText,
    whenText: [timeText, place, pod.locality?.trim()].filter(Boolean).join(' · '),
    priceText,
    joiningText,
    spotsText,
    fewLeft: !expired && left > 0 && left <= FEW_LEFT,
    label: [pod.pod_title, fmt.formatDateTime(pod.pod_date_time) || '—', priceText, spotsText].join(', '),
  };
}
