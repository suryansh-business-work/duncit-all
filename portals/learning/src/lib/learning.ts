import { logs } from '@duncit/logs';
import type { Translate } from '@duncit/shell';
import type { StaffLearning, StaffLearningPortal } from './queries';

/** This console's logger. */
export const LEARNING_PORTAL_LOGGER = logs.portal.learning;

/** The query param the playlist tabs keep their choice in (`/learn/crm?playlist=calling-basics`). */
export const PLAYLIST_PARAM = 'playlist';

/** The "All videos" tab: no playlist picked. */
export const ALL_PLAYLISTS = 'all';

/** How long the search box waits after the last key before it asks the server. */
export const SEARCH_DEBOUNCE_MS = 300;

/** The path of one portal's training. */
export const portalPath = (portal: string) => `/learn/${encodeURIComponent(portal)}`;

/**
 * A portal's name: the server's label, else the shipped name for its key
 * (`learning.portals.<key>`), else the key itself for a portal added later.
 */
export function portalName(t: Translate, entry: Pick<StaffLearningPortal, 'portal' | 'label'>): string {
  if (entry.label) return entry.label;
  const key = `learning.portals.${entry.portal}`;
  const name = t(key);
  return name === key ? entry.portal : name;
}

/**
 * A playlist's value in the URL and in the tab ids: its label in lower case,
 * words joined by dashes — an id reference cannot hold a space. Prefixed so no
 * playlist can be called "all".
 */
export const playlistSlug = (label: string) => `p-${label.toLowerCase().split(' ').filter(Boolean).join('-')}`;

const labelOf = (row: StaffLearning) => row.playlist?.trim() ?? '';

/** The playlists the videos are filed in, each once, in the order they first appear. */
export function playlistsOf(rows: readonly StaffLearning[]): { value: string; label: string }[] {
  const found = new Map<string, string>();
  for (const row of rows) {
    const label = labelOf(row);
    if (label && !found.has(playlistSlug(label))) found.set(playlistSlug(label), label);
  }
  return [...found].map(([value, label]) => ({ value, label }));
}

/** The videos of one playlist, or every video for "All videos". */
export const inPlaylist = (rows: readonly StaffLearning[], playlist: string): StaffLearning[] =>
  playlist === ALL_PLAYLISTS ? [...rows] : rows.filter((row) => labelOf(row) !== '' && playlistSlug(labelOf(row)) === playlist);
