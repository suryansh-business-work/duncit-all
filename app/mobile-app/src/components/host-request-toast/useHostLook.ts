import { hostRequestWords, type HostVenueRequestRow, type WaitingRow } from '@duncit/utils';

import type { ToastLook } from '@/components/venue-request-toast/look';
import { useTranslation } from '@/hooks/useTranslation';

export type HostRow = WaitingRow<HostVenueRequestRow>;

const TONES = {
  countered: { tone: 'warning', icon: 'swap-horiz' },
  rejected: { tone: 'danger', icon: 'event-busy' },
  expired: { tone: 'warning', icon: 'timer-off' },
} as const;

/** The shared words for the host's card, in this platform's colour and icon. */
export function useHostLook(rows: HostRow[]): { look: ToastLook<HostRow>; title: string } | null {
  const { t } = useTranslation();
  const words = hostRequestWords(rows, t);
  if (!words) return null;
  return { look: { ...TONES[words.key], ...words.look }, title: words.title };
}
