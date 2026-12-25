import type { RefObject } from 'react';
import { useSearchParams } from 'react-router';
import { Box, ButtonBase, Typography } from '@mui/material';
import PlaylistPlayIcon from '@mui/icons-material/PlaylistPlay';
import { useTranslation } from '../i18n/useTranslation';
import { WATCH_TAB_PARAM } from './LearningWatchTabs';
import type { LearningVideo } from './types';

interface Props {
  /** The video after this one; none on the last. */
  next?: Pick<LearningVideo, 'title'>;
  /** Where the tabs are, to bring them into view. */
  targetRef: RefObject<HTMLElement | null>;
}

/** On a phone the playlist is a tab further down: this strip names the next video and opens it. */
export default function LearningNextStrip({ next, targetRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const [, setParams] = useSearchParams();
  const openPlaylist = () => {
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        copy.set(WATCH_TAB_PARAM, 'playlist');
        return copy;
      },
      { replace: true },
    );
    targetRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };
  return (
    <ButtonBase
      onClick={openPlaylist}
      data-testid="learning-next-strip"
      sx={{ width: 1, justifyContent: 'flex-start', textAlign: 'left', gap: 1.5, px: 2, py: 1.5, border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: 'action.hover', '&.Mui-focusVisible': { bgcolor: 'action.focus' } }}
    >
      <PlaylistPlayIcon aria-hidden />
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography variant="subtitle2" component="span" noWrap sx={{ display: 'block' }}>
          {next ? t('learning.player.nextStrip', { vars: { title: next.title } }) : t('learning.player.openPlaylist')}
        </Typography>
        {next && (
          <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
            {t('learning.player.openPlaylist')}
          </Typography>
        )}
      </Box>
    </ButtonBase>
  );
}
