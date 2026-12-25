import { useState } from 'react';
import { ButtonBase, Collapse, List, ListItemButton, ListItemText, Paper, Typography, useMediaQuery } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { activeChapterIndex, formatTutorialDuration } from '@duncit/utils';
import type { LearningChapter } from './types';

interface Props {
  /** The list's heading and its name for screen readers. */
  label: string;
  chapters: readonly LearningChapter[];
  /** Where the video is, in seconds: the chapter it is in is marked. */
  position: number;
  onSeek: (seconds: number) => void;
}

/**
 * A Learning's chapters: each one's start and title, the one playing marked; a
 * click jumps to it. The heading opens and closes the list, which starts closed
 * on a phone.
 */
export default function LearningChapters({ label, chapters, position, onSeek }: Readonly<Props>) {
  const compact = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? !compact;
  const current = activeChapterIndex(chapters, position);
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Typography variant="subtitle1" component="h3">
        <ButtonBase onClick={() => setChosen(!open)} aria-expanded={open} sx={{ width: 1, px: 2, py: 1.5, justifyContent: 'space-between', gap: 1, typography: 'inherit', borderRadius: 2, '&.Mui-focusVisible': { bgcolor: 'action.focus' } }}>
          {label}
          {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </ButtonBase>
      </Typography>
      <Collapse in={open} unmountOnExit>
        <List aria-label={label} dense>
          {chapters.map((chapter, index) => (
            <ListItemButton
              key={`${chapter.start_sec}-${chapter.title}`}
              selected={index === current}
              aria-current={index === current ? 'true' : undefined}
              onClick={() => onSeek(chapter.start_sec)}
              sx={{ gap: 1.5 }}
            >
              <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: (theme) => theme.spacing(6) }}>
                {formatTutorialDuration(chapter.start_sec)}
              </Typography>
              <ListItemText primary={chapter.title} slotProps={{ primary: { variant: 'body2' } }} />
            </ListItemButton>
          ))}
        </List>
      </Collapse>
    </Paper>
  );
}
