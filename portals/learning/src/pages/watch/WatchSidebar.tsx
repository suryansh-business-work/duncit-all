import { Link as RouterLink } from 'react-router';
import { Link, List, Paper, Stack, Typography } from '@mui/material';
import { LearningShareButtons, useTranslation } from '@duncit/shell';
import LabeledProgress from '../../components/LabeledProgress';
import { absoluteUrl, isDone, percentOf, playlistLinkPath, playlistPath, watchPath } from '../../lib/learning';
import { stickyMaxHeight, stickyTop, tabListMaxHeight } from '../../lib/layout';
import type { StaffLearning } from '../../lib/queries';
import { useScrollToCurrent } from './useScrollToCurrent';
import WatchSidebarItem from './WatchSidebarItem';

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
  const list = useScrollToCurrent(currentId);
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
        // Theater gives the video the whole width, so this card sits under it: an ordinary block, not a sticky column.
        '[data-theater="true"] &': { position: 'static', maxHeight: 'none' },
      }}
    >
      <Stack spacing={1} sx={{ p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        {path ? (
          <Link component={RouterLink} to={path} variant="subtitle1" underline="hover" sx={{ fontWeight: 700 }}>
            {heading}
          </Link>
        ) : (
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {heading}
          </Typography>
        )}
        {path && rows.length > 0 && <LearningShareButtons url={absoluteUrl(playlistLinkPath(rows[0].id))} title={heading} size="small" />}
        <LabeledProgress
          value={percentOf(done, rows.length)}
          label={t('learning.playlist.progressLabel', { vars: { playlist: heading, done, total: rows.length } })}
          text={t('learning.playlist.progress', { vars: { done, total: rows.length } })}
        />
      </Stack>
      <List ref={list} aria-label={heading} disablePadding sx={{ position: 'relative', overflowY: 'auto', flex: 1, minHeight: 0 }} data-testid="watch-sidebar-list">
        {rows.map((row, index) => (
          <WatchSidebarItem key={row.id} row={row} position={index + 1} current={row.id === currentId} to={watchPath(row.id, { list: slug || null, portal })} />
        ))}
      </List>
    </Paper>
  );
}
