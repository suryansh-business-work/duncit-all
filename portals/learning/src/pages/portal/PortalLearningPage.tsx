import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Box, Button, Stack, TextField } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { LearningWatch, useTranslation, type LearningWatchCopy } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader, useDebouncedValue } from '@duncit/ui';
import { ALL_PLAYLISTS, inPlaylist, PLAYLIST_PARAM, playlistsOf, portalName, SEARCH_DEBOUNCE_MS } from '../../lib/learning';
import { STAFF_LEARNING_PORTALS, type StaffLearningPortalsData } from '../../lib/queries';
import { useStaffLearnings } from './useStaffLearnings';

const TABS_ID = 'learning-playlists';

/**
 * One console's staff training (`/learn/:portal`): a search, a tab per
 * playlist (kept in `?playlist=`), and the shared player beside the playlist,
 * with each video's description and chapters.
 */
export default function PortalLearningPage({ portal }: Readonly<{ portal: string }>) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const search = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);
  const portals = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const entry = portals.data?.staffLearningPortals.find((candidate) => candidate.portal === portal);
  const name = portalName(t, entry ?? { portal });
  const list = useStaffLearnings(portal, search);
  const playlists = playlistsOf(list.rows);
  const tabs = useTabParam({
    items: [{ value: ALL_PLAYLISTS, label: t('learning.portal.allPlaylists') }, ...playlists],
    fallback: ALL_PLAYLISTS,
    param: PLAYLIST_PARAM,
  });
  const showTabs = playlists.length > 0;

  const copy: LearningWatchCopy = {
    heading: t('learning.portal.playlistLabel'),
    nowPlaying: t('learning.portal.nowPlaying'),
    showMore: t('learning.portal.showMore'),
    loading: t('learning.portal.loading'),
    empty: search ? t('learning.portal.emptySearch', { vars: { search } }) : t('learning.portal.empty'),
    progress: ({ done, remaining }) => t('learning.portal.progress', { vars: { done, remaining } }),
    chapters: t('learning.portal.chapters'),
  };

  return (
    <Stack spacing={2}>
      <Button component={RouterLink} to="/" startIcon={<ArrowBackIcon />} sx={{ alignSelf: 'flex-start' }}>
        {t('learning.portal.back')}
      </Button>
      <PageHeader
        title={t('learning.portal.title', { vars: { portal: name } })}
        subtitle={t('learning.portal.subtitle')}
        actions={
          <TextField
            type="search"
            size="small"
            label={t('learning.portal.searchLabel')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        }
      />
      {showTabs && <DuncitTabs {...tabs} idPrefix={TABS_ID} aria-label={t('learning.portal.playlistsLabel')} searchable={false} />}
      <Box {...(showTabs ? tabPanelProps(TABS_ID, tabs.value) : {})}>
        <LearningWatch key={`${portal}|${search}|${tabs.value}`} list={{ ...list, rows: inPlaylist(list.rows, tabs.value) }} copy={copy} />
      </Box>
    </Stack>
  );
}
