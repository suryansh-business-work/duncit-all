import { flattenCatalogue, LEARNING_BUNDLE, MWEB_BUNDLE } from '@duncit/app-settings';

/** The player's own words — play, subtitles, speed, audio, the load failure — in mWeb's `mweb.tutorials.*`. */
const PLAYER_PREFIX = 'mweb.tutorials.';

/**
 * What this console compiles in as its LocaleProvider fallback: its own
 * `learning.*` namespace and the player's `mweb.tutorials.*` slice — not the
 * rest of mWeb's namespace. Server translations still win over both.
 */
export const LEARNING_FALLBACK: Record<string, string> = {
  ...flattenCatalogue(LEARNING_BUNDLE),
  ...Object.fromEntries(Object.entries(flattenCatalogue(MWEB_BUNDLE)).filter(([key]) => key.startsWith(PLAYER_PREFIX))),
};
