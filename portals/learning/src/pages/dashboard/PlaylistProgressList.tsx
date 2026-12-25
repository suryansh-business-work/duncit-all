import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import type { LearningLanguage, LearningPlaylistProgress } from '../../lib/types';
import ConsolePlaylists from './ConsolePlaylists';
import { playlistsByConsole } from './playlistOrder';

/** Progress by playlist: each console's top few, with "See all" for the rest, in a box of bounded height that scrolls on its own. */
export default function PlaylistProgressList({ playlists, language }: Readonly<{ playlists: readonly LearningPlaylistProgress[]; language: LearningLanguage }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('learning.playlistsProgress.title')} subtitle={t('learning.playlistsProgress.subtitle')}>
      {/* Every row holds links and buttons, so tabbing through them scrolls the box for the keyboard. */}
      <Box role="region" aria-label={t('learning.playlistsProgress.title')} data-testid="playlist-progress-scroll" sx={{ maxHeight: (theme) => theme.spacing(60), overflowY: 'auto', pr: 1 }}>
        <Stack spacing={3}>
          {playlistsByConsole(playlists).map((group) => (
            <ConsolePlaylists key={group.portal} group={group} language={language} />
          ))}
        </Stack>
      </Box>
    </SectionCard>
  );
}
