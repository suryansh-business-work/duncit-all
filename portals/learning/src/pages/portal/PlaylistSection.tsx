import { Link as RouterLink } from 'react-router';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CopyButton, SectionCard } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import VideoCard from '../../components/VideoCard';
import { formatHours, secondsToHours } from '../../lib/format';
import { absoluteUrl, cardPercent, isDone, percentOf, playlistPath, watchPath, type PlaylistSection as Section } from '../../lib/learning';

const GRID_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, listStyle: 'none', m: 0, p: 0 } as const;

export interface PlaylistSectionProps {
  portal: string;
  section: Section;
  /** Offer "Open playlist" (the portal page does; the playlist's own page is already there). */
  openable?: boolean;
}

/**
 * One playlist of a portal: its name, its own address with a copy button, how
 * far along the person is, and its videos, each with its bar and check mark.
 */
export default function PlaylistSection({ portal, section, openable = false }: Readonly<PlaylistSectionProps>) {
  const { t } = useTranslation();
  const name = section.label ?? t('learning.portal.unfiled');
  const path = section.label ? playlistPath(portal, section.slug) : null;
  const total = section.cards.length;
  return (
    <SectionCard
      title={name}
      subtitle={t('learning.playlist.meta', { count: total, vars: { hours: formatHours(secondsToHours(section.seconds)) } })}
      action={
        path && (
          <Stack direction="row" sx={{ alignItems: 'center' }}>
            {openable && (
              <Button component={RouterLink} to={path} size="small">
                {t('learning.playlist.open')}
              </Button>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary', display: { xs: 'none', lg: 'block' }, wordBreak: 'break-all' }}>
              {absoluteUrl(path)}
            </Typography>
            <CopyButton
              text={absoluteUrl(path)}
              label={t('learning.playlist.copyLink', { vars: { playlist: name } })}
              doneMessage={t('learning.copy.done')}
              failedMessage={t('learning.copy.failed')}
            />
          </Stack>
        )
      }
    >
      <Stack spacing={2}>
        <LabeledProgress
          value={percentOf(section.done, total)}
          label={t('learning.playlist.progressLabel', { vars: { playlist: name, done: section.done, total } })}
          text={t('learning.playlist.progress', { vars: { done: section.done, total } })}
        />
        <Box component="ul" sx={GRID_SX} aria-label={name}>
          {section.cards.map((card) => (
            <Box component="li" key={card.id}>
              <VideoCard
                id={card.id}
                title={card.title}
                thumbnailUrl={card.thumbnail_url}
                durationSec={card.duration_sec}
                percent={cardPercent(card)}
                done={isDone(card)}
                to={watchPath(card.id, { list: section.slug || null, portal })}
                url={absoluteUrl(watchPath(card.id, { list: section.slug || null }))}
                counts={{ views: card.view_count, likes: card.like_count, comments: card.comment_count }}
              />
            </Box>
          ))}
        </Box>
      </Stack>
    </SectionCard>
  );
}
