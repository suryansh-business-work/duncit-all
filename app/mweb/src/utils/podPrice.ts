import { podPriceText } from '@duncit/utils';
import type { useTranslation } from '../i18n/useTranslation';

interface PricedPod {
  pod_type?: string | null;
  pod_amount?: number | null;
  mandatory_charges_total?: number | null;
}

/** The price on a pod card, the reel and the pod page: "Free" or the ticket,
 * plus what every guest also pays at the venue. Native twin: podPriceLabel. */
export function podPriceLabel(
  pod: PricedPod,
  format: (amount: number) => string,
  t: ReturnType<typeof useTranslation>['t'],
): string {
  const isFree = pod.pod_type === 'FREE';
  return podPriceText({
    price: isFree ? t('mweb.podDetails.free') : format(Number(pod.pod_amount) || 0),
    isFree,
    mandatoryCharges: pod.mandatory_charges_total,
    money: format,
    t,
  });
}
