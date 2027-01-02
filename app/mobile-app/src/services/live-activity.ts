import { requireOptionalNativeModule } from 'expo';

import { config } from '@/constants/config';

/** The iOS half of modules/request-countdown; absent on Android, the web and older builds. */
interface CountdownCards {
  startToken(endpoint: string): Promise<string | null>;
}

/**
 * This iPhone's push-to-start token, which lets the server start the ticking
 * countdown card (a Live Activity). Null where there can be none: Android, iOS
 * below 17.2, Live Activities switched off, or a build without the widget.
 *
 * The native side is handed the API address because it reports each card's own
 * token itself, with no JavaScript running.
 */
export async function liveActivityStartToken(): Promise<string | null> {
  const cards = requireOptionalNativeModule<CountdownCards>('RequestCountdown');
  if (!cards) return null;
  // A failure costs the card only: this phone still registers for notifications.
  return cards.startToken(`${config.apiUrl}/graphql`).catch(() => null);
}
