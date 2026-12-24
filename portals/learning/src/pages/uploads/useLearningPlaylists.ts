import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import type { TutorialLanguageCode } from '@duncit/utils';
import { LEARNING_PORTAL_VIDEOS } from './queries';

export interface PortalVideo {
  id: string;
  title: string;
  playlist: string | null;
  language: TutorialLanguageCode;
  sort_order: number;
}

interface PortalVideosData {
  learningVideosTable: { total: number; rows: PortalVideo[] };
}

/** The largest page the table queries answer. */
export const PORTAL_VIDEOS_PAGE_SIZE = 100;

/**
 * One console's videos in play order, and the playlist names among them. The
 * upload dialog offers the names; the reorder dialog lists a playlist's videos.
 * Nothing is read until a console is chosen.
 */
export function useLearningPlaylists(portal: string) {
  const { data, loading, error, refetch } = useQuery<PortalVideosData>(LEARNING_PORTAL_VIDEOS, {
    variables: { portal, query: { page: 1, page_size: PORTAL_VIDEOS_PAGE_SIZE, sort_by: 'sort_order', sort_dir: 'asc', filters: [], search: null } },
    skip: !portal,
    fetchPolicy: 'cache-and-network',
  });
  const rows = useMemo(() => data?.learningVideosTable.rows ?? [], [data]);
  const playlists = useMemo(() => [...new Set(rows.map((row) => row.playlist).filter((name): name is string => Boolean(name)))], [rows]);
  return { rows, total: data?.learningVideosTable.total ?? 0, playlists, loading, error, reload: refetch };
}
