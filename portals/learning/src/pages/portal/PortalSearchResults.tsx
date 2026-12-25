import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { groupByPlaylist, SEARCH_DEBOUNCE_MS } from '../../lib/learning';
import { STAFF_LEARNING_CARDS } from '../../lib/queries';
import type { LearningCard, LearningCardsData, LearningLanguage, LearningPlaylistSummary } from '../../lib/types';
import PlaylistSection from './PlaylistSection';
import { firstPageVariables, useLearningCards } from './useLearningCards';

export interface PortalSearchResultsProps {
  portal: string;
  language: LearningLanguage;
  /** What is in the search box right now. */
  text: string;
  playlists: readonly LearningPlaylistSummary[];
  editable: boolean;
}

const fold = (value: string) => value.normalize('NFKD').toLowerCase();

/**
 * Search on a console's page. The videos already loaded are filtered by title
 * and playlist as the person types; the server's answer (which also reads
 * descriptions) is added when it arrives, so the list never empties while it waits.
 */
export default function PortalSearchResults({ portal, language, text, playlists, editable }: Readonly<PortalSearchResultsProps>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const query = text.trim();
  const search = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const server = useLearningCards({ portal, language, search }, search === '');

  const local = useMemo(() => {
    const needle = fold(query);
    const loaded = playlists.flatMap(
      (entry) =>
        client.readQuery<LearningCardsData>({ query: STAFF_LEARNING_CARDS, variables: firstPageVariables({ portal, language, playlistSlug: entry.slug }) })?.staffLearnings.rows ?? [],
    );
    return loaded.filter((card) => fold(`${card.title} ${card.playlist ?? ''}`).includes(needle));
  }, [client, language, playlists, portal, query]);

  const cards: LearningCard[] = useMemo(() => {
    const shown = new Set(local.map((card) => card.id));
    return [...local, ...server.rows.filter((card) => !shown.has(card.id))];
  }, [local, server.rows]);
  const sections = useMemo(() => groupByPlaylist(cards), [cards]);
  const waiting = query !== search || server.loading;

  return (
    <Stack spacing={2}>
      {waiting && (
        <Stack spacing={0.5} role="status">
          <LinearProgress aria-hidden="true" />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('learning.portal.searchingMore')}
          </Typography>
        </Stack>
      )}
      {server.error && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={server.retry}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('mweb.tutorials.loadFailed')}
        </Alert>
      )}
      {!waiting && !server.error && cards.length === 0 && <Alert severity="info">{t('learning.portal.emptySearch', { vars: { search: query } })}</Alert>}
      {sections.map((section) => (
        <PlaylistSection key={section.slug || 'unfiled'} portal={portal} section={section} editable={editable} />
      ))}
    </Stack>
  );
}
