import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import TimerOffIcon from '@mui/icons-material/TimerOff';
import { hostRequestWords, type HostVenueRequestRow, type WaitingRow } from '@duncit/utils';

import { useTranslation } from '../../i18n/useTranslation';
import type { ToastLook } from '../venue-request-toast/look';

export type HostRow = WaitingRow<HostVenueRequestRow>;

const TONES = {
  countered: { tone: 'warning', Icon: SwapHorizIcon },
  rejected: { tone: 'error', Icon: EventBusyIcon },
  expired: { tone: 'warning', Icon: TimerOffIcon },
} as const;

/** The shared words for the host's card, in this platform's colour and icon. */
export function useHostLook(rows: HostRow[]): { look: ToastLook<HostRow>; title: string } | null {
  const { t } = useTranslation();
  const words = hostRequestWords(rows, t);
  if (!words) return null;
  return { look: { ...TONES[words.key], ...words.look }, title: words.title };
}
