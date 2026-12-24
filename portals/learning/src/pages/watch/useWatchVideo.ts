import { useMemo } from 'react';
import { STAFF_LEARNINGS, type StaffLearning } from '../../lib/queries';
import { useStaffPages } from '../../lib/useStaffPages';

export type WatchProblem = 'loading' | 'forbidden' | 'missing' | 'error';

/** The video the address names with its playlist, or why there is none yet. */
export type WatchVideo =
  | { status: 'ready'; current: StaffLearning; playlist: readonly StaffLearning[]; retry: () => void }
  | { status: WatchProblem; current?: undefined; playlist: readonly StaffLearning[]; retry: () => void };

/** True when this row is the video `id` names, in either language. */
const isVideo = (row: StaffLearning, id: string): boolean => row.id === id || Boolean(row.language_versions?.some((version) => version.id === id));

const NO_ROWS: readonly StaffLearning[] = [];

/**
 * The video an address names with the playlist it belongs to. The list is
 * asked for in one language, so the other recording comes with each row as a
 * `language_version`. `portal` (from `?p=`) narrows the question to one
 * console; without it every console the person may watch is read, page by page,
 * until the video turns up.
 */
export function useWatchVideo(id: string, portal: string | null): WatchVideo {
  const pages = useStaffPages<StaffLearning>(STAFF_LEARNINGS, { portal, search: null, language: 'en' });
  const current = useMemo(() => pages.rows.find((row) => isVideo(row, id)), [pages.rows, id]);
  const playlist = useMemo(
    () => (current ? pages.rows.filter((row) => row.portal === current.portal && (row.playlist ?? null) === (current.playlist ?? null)) : NO_ROWS),
    [pages.rows, current],
  );
  if (current) return { status: 'ready', current, playlist, retry: pages.retry };
  let status: WatchProblem = 'missing';
  if (pages.forbidden) status = 'forbidden';
  else if (pages.error || pages.pagesFailed) status = 'error';
  else if (pages.loading || pages.loadingMore) status = 'loading';
  return { status, playlist, retry: pages.retry };
}
