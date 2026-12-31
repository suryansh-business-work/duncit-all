import { useTranslation } from '../i18n/useTranslation';
import { podCardText, type PodCardText } from '../utils/podCardText';
import { usePricing } from './usePricing';
import type { CardPod } from '../utils/cardTypes';

/** A pod card's words, in the member's language and currency. */
export function usePodCardText(pod: CardPod, showPlace = false): PodCardText {
  const { t } = useTranslation();
  const { format } = usePricing();
  return podCardText(pod, format, t, showPlace);
}
