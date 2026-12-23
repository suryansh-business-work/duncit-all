import { List, ListItemButton, ListItemText, Paper, Typography } from '@mui/material';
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

/** A Learning's chapters: each one's start and title, the one playing marked; a click jumps to it. */
export default function LearningChapters({ label, chapters, position, onSeek }: Readonly<Props>) {
  const current = activeChapterIndex(chapters, position);
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Typography variant="subtitle1" component="h3" sx={{ px: 2, pt: 1.5 }}>
        {label}
      </Typography>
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
    </Paper>
  );
}
