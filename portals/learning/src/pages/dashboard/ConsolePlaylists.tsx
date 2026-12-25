import { Link as RouterLink } from 'react-router';
import { Box, Button, Link, Stack, Typography } from '@mui/material';
import { LearningShareButtons, useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount } from '../../lib/format';
import { absoluteUrl, percentOf, playlistLinkPath, playlistPath, portalName, portalPath } from '../../lib/learning';
import type { LearningLanguage } from '../../lib/types';
import { findPlaylist, usePlaylists } from '../portal/usePlaylists';
import type { ConsolePlaylistGroup } from './playlistOrder';

/** One console's top playlists, each with its bar and its Share / Copy link, and a way to the rest. */
export default function ConsolePlaylists({ group, language }: Readonly<{ group: ConsolePlaylistGroup; language: LearningLanguage }>) {
  const { t } = useTranslation();
  const name = portalName(t, { portal: group.portal });
  // Only for the id each short link is built from; without it the link uses the playlist's name.
  const { playlists } = usePlaylists(group.portal, language);
  return (
    <Box component="section" aria-label={name}>
      <Typography variant="overline" component="h3" sx={{ color: 'text.secondary' }}>
        {name}
      </Typography>
      <Stack component="ul" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} aria-label={name}>
        {group.top.map((entry) => {
          const path = playlistPath(entry.portal, entry.slug);
          const lead = findPlaylist(playlists, entry.slug)?.lead_id;
          return (
            <Box component="li" key={entry.slug}>
              <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                <Link component={RouterLink} to={path} underline="hover" variant="subtitle2" sx={{ minWidth: 0 }}>
                  {entry.playlist}
                </Link>
                <LearningShareButtons url={absoluteUrl(lead ? playlistLinkPath(lead) : path)} title={entry.playlist} size="small" />
              </Stack>
              <LabeledProgress
                value={percentOf(entry.videos_completed, entry.videos_total)}
                label={t('learning.playlistsProgress.barLabel', { vars: { playlist: entry.playlist, done: entry.videos_completed, total: entry.videos_total } })}
                text={t('learning.portalsProgress.count', { vars: { done: formatCount(entry.videos_completed), total: formatCount(entry.videos_total) } })}
              />
            </Box>
          );
        })}
      </Stack>
      {group.total > group.top.length && (
        <Button component={RouterLink} to={portalPath(group.portal)} size="small">
          {t('learning.playlistsProgress.seeAll', { vars: { portal: name } })}
        </Button>
      )}
    </Box>
  );
}
