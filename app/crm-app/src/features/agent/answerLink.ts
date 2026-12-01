import type { NavigationProp } from '@react-navigation/native';

import { config } from '@/constants/config';
import type { AppStackParamList } from '@/navigation/types';
import { crmScreenFor } from './crmPaths';
import type { AskBotLink } from './useAskBot';

/** What pressing one of an answer's links does. */
export type AnswerTarget =
  /** The person cannot open that console. */
  | { type: 'noAccess' }
  /** It has no address here (the member app, on a developer's server). */
  | { type: 'noAddress' }
  /** A CRM page this app has a screen for. */
  | { type: 'screen'; open: (navigation: NavigationProp<AppStackParamList>) => void }
  /** Another console, or a CRM page with no screen here: it opens in the browser. */
  | { type: 'browser'; url: string };

const HTTPS = 'https://';
const STAGING = 'staging.';

/**
 * The address on the stack this app talks to. The server works the stack out
 * from a browser's origin, which a phone does not send, so it always answers
 * with production: from a staging build that would open other data.
 */
function onThisStack(url: string, apiUrl: string): string {
  const staging = apiUrl.startsWith(`${HTTPS}${STAGING}`);
  if (!staging || url.startsWith(`${HTTPS}${STAGING}`)) return url;
  return `${HTTPS}${STAGING}${url.slice(HTTPS.length)}`;
}

/** Where one link of an answer goes: never to a page that cannot be opened from here. */
export function answerTarget(link: AskBotLink, apiUrl: string = config.apiUrl): AnswerTarget {
  if (!link.has_access) return { type: 'noAccess' };
  const open = link.surface_key === config.portalKey ? crmScreenFor(link.path) : null;
  if (open) return { type: 'screen', open };
  // A developer's localhost address is not reachable from a phone.
  if (!link.url.startsWith(HTTPS)) return { type: 'noAddress' };
  return { type: 'browser', url: onThisStack(link.url, apiUrl) };
}
