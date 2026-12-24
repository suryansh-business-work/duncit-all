import { Link as RouterLink } from 'react-router';
import { Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CopyButton, SectionCard } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import { formatCount } from '../../lib/format';
import { absoluteUrl, percentOf, playlistPath, portalName } from '../../lib/learning';
import type { LearningPlaylistProgress } from '../../lib/types';

/** One bar per playlist: videos done out of its total, a link to open it and one to copy its address. */
export default function PlaylistProgressList({ playlists }: Readonly<{ playlists: readonly LearningPlaylistProgress[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('learning.playlistsProgress.title')} subtitle={t('learning.playlistsProgress.subtitle')}>
      <Stack component="ul" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} aria-label={t('learning.playlistsProgress.title')}>
        {playlists.map((entry) => {
          const path = playlistPath(entry.portal, entry.slug);
          return (
            <li key={`${entry.portal}/${entry.slug}`}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Stack sx={{ minWidth: 0 }}>
                  <Link component={RouterLink} to={path} underline="hover" variant="subtitle2">
                    {entry.playlist}
                  </Link>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {portalName(t, { portal: entry.portal })}
                  </Typography>
                </Stack>
                <CopyButton
                  text={absoluteUrl(path)}
                  label={t('learning.playlist.copyLink', { vars: { playlist: entry.playlist } })}
                  doneMessage={t('learning.copy.done')}
                  failedMessage={t('learning.copy.failed')}
                />
              </Stack>
              <LabeledProgress
                value={percentOf(entry.videos_completed, entry.videos_total)}
                label={t('learning.playlistsProgress.barLabel', { vars: { playlist: entry.playlist, done: entry.videos_completed, total: entry.videos_total } })}
                text={t('learning.portalsProgress.count', { vars: { done: formatCount(entry.videos_completed), total: formatCount(entry.videos_total) } })}
              />
            </li>
          );
        })}
      </Stack>
    </SectionCard>
  );
}
