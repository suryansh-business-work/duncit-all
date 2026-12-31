import { useTranslation } from '../i18n/useTranslation';
import { podCardText, type PodCardText } from '../utils/podCardText';
import { usePricing } from './usePricing';

/** A pod card's words, in the member's language and currency. */
export function usePodCardText(pod: any, showPlace = false): PodCardText {
  const { t } = useTranslation();
  const { format } = usePricing();
  return podCardText(pod, format, t, showPlace);
}
