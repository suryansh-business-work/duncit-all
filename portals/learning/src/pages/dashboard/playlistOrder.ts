import { percentOf } from '../../lib/learning';
import type { LearningPlaylistProgress } from '../../lib/types';

/** How many playlists a console shows on the dashboard before "See all". */
export const DASHBOARD_PLAYLISTS = 5;

/** 0: started and not finished, 1: not started, 2: finished. */
const stage = (entry: LearningPlaylistProgress): number => {
  if (entry.videos_total > 0 && entry.videos_completed >= entry.videos_total) return 2;
  return entry.videos_completed > 0 ? 0 : 1;
};

const percent = (entry: LearningPlaylistProgress) => percentOf(entry.videos_completed, entry.videos_total);

export interface ConsolePlaylistGroup {
  portal: string;
  /** The first few worth opening next. */
  top: LearningPlaylistProgress[];
  total: number;
}

/**
 * The dashboard's playlists by console, each cut to the few worth opening next:
 * the ones under way (furthest first), then untouched ones in the team's order,
 * then finished ones.
 */
export function playlistsByConsole(playlists: readonly LearningPlaylistProgress[]): ConsolePlaylistGroup[] {
  const consoles = new Map<string, LearningPlaylistProgress[]>();
  for (const entry of playlists) consoles.set(entry.portal, [...(consoles.get(entry.portal) ?? []), entry]);
  return [...consoles.entries()].map(([portal, entries]) => {
    const ordered = [...entries].sort((a, b) => stage(a) - stage(b) || (stage(a) === 0 ? percent(b) - percent(a) : 0));
    return { portal, top: ordered.slice(0, DASHBOARD_PLAYLISTS), total: entries.length };
  });
}
