import { useState } from 'react';
import { useMatch, useNavigate } from 'react-router';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import { Box, Drawer, Fab, Stack } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { aboveFooter, LearningAskAi, useTranslation, type LearningAskSource } from '@duncit/shell';
import { watchPath } from '../lib/learning';
import { readLearningLanguage } from '../lib/useLearningLanguage';

/**
 * The floating "Ask AI" button and the drawer it opens, on every page but the
 * watch page (which has Ask AI as a tab beside the transcript, and a mini
 * player in the same corner). The chat follows the page: on a console's pages
 * it asks about that console's videos, elsewhere about every video the person
 * may watch. A source in an answer opens that video at that second.
 */
export default function AskAiLauncher() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // The shell wraps every route, so the console is read from the address, not from a route's params.
  const portal = useMatch({ path: '/p/:portal', end: false })?.params.portal;
  const onWatchPage = useMatch('/watch/:id') !== null;
  const [open, setOpen] = useState(false);

  if (onWatchPage) return null;

  const openSource = (source: LearningAskSource) => {
    setOpen(false);
    navigate(watchPath(source.tutorial_id, { t: source.start_sec }));
  };

  return (
    <>
      <Fab
        variant="extended"
        color="primary"
        onClick={() => setOpen(true)}
        sx={{
          position: 'fixed',
          // From tablets up the Agent's tab sits on this edge, so the button stands clear of it.
          // MUI calls a theme function for the whole property only, never for one breakpoint.
          right: (theme) => ({ xs: `max(${theme.spacing(2)}, env(safe-area-inset-right))`, sm: theme.spacing(7) }),
          bottom: (theme) => aboveFooter(theme.spacing(2)),
          zIndex: (theme) => theme.zIndex.fab,
        }}
      >
        <AutoAwesomeIcon sx={{ mr: 1 }} aria-hidden />
        {t('learning.ask.open')}
      </Fab>
      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{ paper: { sx: { width: (theme) => ({ xs: '100%', sm: theme.spacing(60) }), maxWidth: '100%' } } }}
      >
        <Stack sx={{ height: '100%', minHeight: 0 }}>
          <Stack direction="row" sx={{ justifyContent: 'flex-end', px: 1, pt: 1 }}>
            <DuncitIconButton aria-label={t('learning.ask.close')} onClick={() => setOpen(false)}>
              <CloseIcon />
            </DuncitIconButton>
          </Stack>
          <Box sx={{ flex: 1, minHeight: 0 }}>
            <LearningAskAi portal={portal} language={readLearningLanguage()} onOpenSource={openSource} variant="drawer" />
          </Box>
        </Stack>
      </Drawer>
    </>
  );
}
