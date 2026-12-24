import { Link as RouterLink } from 'react-router';
import { Box, Link, List, ListItemButton, Paper, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useTranslation } from '@duncit/shell';
import { CopyButton } from '@duncit/ui';
import LabeledProgress from '../../components/LabeledProgress';
import VideoCounts from '../../components/VideoCounts';
import { formatClock } from '../../lib/format';
import { absoluteUrl, cardPercent, isDone, percentOf, playlistPath, watchPath } from '../../lib/learning';
import { stickyMaxHeight, stickyTop, tabListMaxHeight } from '../../lib/layout';
import type { StaffLearning } from '../../lib/queries';

export interface WatchSidebarProps {
  /** The playlist's name; null for a video filed in none. */
  name: string | null;
  portal: string;
  /** The playlist's slug in its address ('' when it has none). */
  slug: string;
  rows: readonly StaffLearning[];
  currentId: string;
  /** 'column' sticks beside the player (desktop); 'tab' sits in a tab under it on phones and tablets. */
  placement?: 'column' | 'tab';
}

/**
 * The playlist beside the player, with its OWN scroll: it sticks to the top of
 * the page and scrolls by itself, so a long playlist never drags the page and
 * the page never hides the playlist. Each video shows its bar and check mark.
 */
export default function WatchSidebar({ name, portal, slug, rows, currentId, placement = 'column' }: Readonly<WatchSidebarProps>) {
  const { t } = useTranslation();
  const column = placement === 'column';
  const done = rows.filter(isDone).length;
  const heading = name ?? t('learning.portal.unfiled');
  const path = name ? playlistPath(portal, slug) : null;
  return (
    <Paper
      variant="outlined"
      component="aside"
      aria-label={heading}
      sx={{
        borderRadius: 2,
        position: column ? 'sticky' : 'static',
        top: column ? stickyTop : undefined,
        display: 'flex',
        flexDirection: 'column',
        maxHeight: column ? stickyMaxHeight : tabListMaxHeight,
        overflow: 'hidden',
      }}
    >
      <Stack spacing={1} sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          {path ? (
            <Link component={RouterLink} to={path} variant="subtitle1" underline="hover" sx={{ fontWeight: 700 }}>
              {heading}
            </Link>
          ) : (
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {heading}
            </Typography>
          )}
          {path && (
            <CopyButton
              text={absoluteUrl(path)}
              label={t('learning.playlist.copyLink', { vars: { playlist: heading } })}
              doneMessage={t('learning.copy.done')}
              failedMessage={t('learning.copy.failed')}
            />
          )}
        </Stack>
        <LabeledProgress
          value={percentOf(done, rows.length)}
          label={t('learning.playlist.progressLabel', { vars: { playlist: heading, done, total: rows.length } })}
          text={t('learning.playlist.progress', { vars: { done, total: rows.length } })}
        />
      </Stack>
      <List aria-label={heading} disablePadding sx={{ overflowY: 'auto', flex: 1, minHeight: 0 }} data-testid="watch-sidebar-list">
        {rows.map((row, index) => {
          const current = row.id === currentId;
          return (
            <ListItemButton
              key={row.id}
              component={RouterLink}
              to={watchPath(row.id, { list: slug || null, portal })}
              selected={current}
              aria-current={current ? 'true' : undefined}
              ref={current ? (node: HTMLElement | null) => node?.scrollIntoView?.({ block: 'nearest' }) : undefined}
              sx={{ gap: 1.5, alignItems: 'flex-start' }}
            >
              <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(2.5), pt: 0.25 }}>
                {index + 1}
              </Typography>
              <Box component="img" src={row.thumbnail_url} alt="" loading="lazy" sx={{ width: (theme) => theme.spacing(12), aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 }} />
              <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2">{row.title}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {current ? t('learning.watch.nowPlaying') : formatClock(row.duration_sec)}
                </Typography>
                <VideoCounts views={row.view_count} likes={row.like_count} comments={row.comment_count} />
                <LabeledProgress
                  value={cardPercent(row)}
                  color={isDone(row) ? 'success' : 'primary'}
                  label={t('learning.video.progressLabel', { vars: { title: row.title } })}
                  text=""
                />
              </Stack>
              {isDone(row) && <CheckCircleIcon fontSize="small" color="success" titleAccess={t('learning.video.completed')} data-testid={`sidebar-done-${row.id}`} />}
            </ListItemButton>
          );
        })}
      </List>
    </Paper>
  );
}
