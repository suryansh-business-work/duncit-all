import { useQuery } from '@apollo/client/react';
import { fireAndForget } from '@duncit/logs';
import { errorCodeOf, LEARNING_PORTAL_LOGGER, matchesSlug, UNFILED_SLUG } from '../../lib/learning';
import { STAFF_LEARNING_PLAYLISTS } from '../../lib/queries';
import type { LearningLanguage, LearningPlaylistsData, LearningPlaylistSummary } from '../../lib/types';

const NONE: LearningPlaylistSummary[] = [];

/** A console's playlists with their totals, as the server orders them; no video is loaded for them. */
export function usePlaylists(portal: string, language: LearningLanguage, skip = false) {
  const { data, loading, error, refetch } = useQuery<LearningPlaylistsData>(STAFF_LEARNING_PLAYLISTS, { variables: { portal, language }, skip });
  return {
    playlists: data?.staffLearningPlaylists ?? NONE,
    ready: Boolean(data),
    loading: loading && !data,
    forbidden: !data && errorCodeOf(error) === 'FORBIDDEN',
    error: Boolean(error) && !data,
    retry: () => fireAndForget(refetch(), LEARNING_PORTAL_LOGGER, 'LearningPlaylists', 'retry'),
  };
}

/** The playlist a link's slug names (old slugs included). */
export const findPlaylist = (playlists: readonly LearningPlaylistSummary[], slug: string): LearningPlaylistSummary | undefined =>
  playlists.find((entry) => (entry.playlist ? matchesSlug(entry.playlist, slug) : slug === UNFILED_SLUG));
