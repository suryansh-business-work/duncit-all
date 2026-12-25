import { Box } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import VideoCard from '../../components/VideoCard';
import { absoluteUrl, playlistSlug, watchPath } from '../../lib/learning';
import type { LearningContinueItem } from '../../lib/types';

const GRID_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, listStyle: 'none', m: 0, p: 0 } as const;

/** What to pick up where it was left: the started videos, each with its bar. */
export default function ContinueWatching({ items }: Readonly<{ items: readonly LearningContinueItem[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('learning.continue.title')} subtitle={t('learning.continue.subtitle')}>
      {items.length === 0 ? (
        <Box role="note" sx={{ color: 'text.secondary', typography: 'body2' }}>
          {t('learning.continue.empty')}
        </Box>
      ) : (
        <Box component="ul" sx={GRID_SX} aria-label={t('learning.continue.title')}>
          {items.map((item) => {
            const list = item.playlist ? playlistSlug(item.playlist) : null;
            return (
              <Box component="li" key={item.tutorial_id}>
                <VideoCard
                  id={item.tutorial_id}
                  title={item.title}
                  thumbnailUrl={item.thumbnail_url}
                  durationSec={item.duration_sec}
                  percent={item.watched_pct}
                  done={false}
                  started
                  to={watchPath(item.tutorial_id, { list, portal: item.portal })}
                  url={absoluteUrl(watchPath(item.tutorial_id))}
                  caption={item.playlist}
                />
              </Box>
            );
          })}
        </Box>
      )}
    </SectionCard>
  );
}
