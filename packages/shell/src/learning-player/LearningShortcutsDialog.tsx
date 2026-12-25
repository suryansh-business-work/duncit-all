import { Box, Dialog, DialogContent, DialogTitle, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useTranslation } from '../i18n/useTranslation';
import LearningIconButton from './LearningIconButton';
import { LEARNING_SHORTCUT_GROUPS } from './learningKeys';
import { useStageContainer } from './learningStage';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Whether the keys work anywhere on the page, and the switch for it. */
  pageShortcuts: boolean;
  onPageShortcuts: (on: boolean) => void;
}

/** Every key the player answers to, by group. It opens inside the player, so it can be read in full screen too. */
export default function LearningShortcutsDialog({ open, onClose, pageShortcuts, onPageShortcuts }: Readonly<Props>) {
  const { t } = useTranslation();
  const container = useStageContainer();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      container={container}
      disableScrollLock
      fullWidth
      maxWidth="sm"
      aria-labelledby="learning-shortcuts-title"
      // The dialog's keys are its own: Space must not also pause the video behind it.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <DialogTitle id="learning-shortcuts-heading" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* The dialog is named by the words alone, not by the close button beside them. */}
        <span id="learning-shortcuts-title">{t('learning.player.shortcuts')}</span>
        <LearningIconButton label={t('learning.player.close')} onClick={onClose} sx={{ color: 'text.primary' }}>
          <CloseIcon />
        </LearningIconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <FormControlLabel control={<Switch checked={pageShortcuts} onChange={(_event, on) => onPageShortcuts(on)} />} label={t('learning.player.pageShortcuts')} />
          {LEARNING_SHORTCUT_GROUPS.map((group) => (
            <Box key={group.id} component="section" aria-labelledby={`learning-shortcut-group-${group.id}`}>
              <Typography id={`learning-shortcut-group-${group.id}`} variant="overline" component="h3" sx={{ color: 'text.secondary' }}>
                {t(`learning.player.shortcutGroup.${group.id}`)}
              </Typography>
              <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.75, alignItems: 'center' }}>
                {group.items.map((item) => (
                  <Box key={item.id} sx={{ display: 'contents' }}>
                    <Box component="dt" sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                      {item.keys.map((key) => (
                        <Box key={key} component="kbd" sx={{ px: 0.75, py: 0.25, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover', typography: 'caption', fontFamily: 'inherit' }}>
                          {key}
                        </Box>
                      ))}
                    </Box>
                    <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                      {t(`learning.player.shortcut.${item.id}`)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          ))}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
