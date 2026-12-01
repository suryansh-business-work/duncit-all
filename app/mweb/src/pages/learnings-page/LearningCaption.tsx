import { useState } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCard } from './queries';

interface Props {
  card: LearningCard;
  topicLabel: string;
}

const glassChip = (theme: Theme) => ({
  height: 26,
  bgcolor: alpha(theme.palette.common.white, 0.16),
  color: 'common.white',
  fontWeight: 600,
  backdropFilter: 'blur(8px)',
  '& .MuiChip-icon': { color: 'common.white', fontSize: 15 },
});

/** Two lines at rest; everything once opened, scrolling inside its own box. */
const textSx = (open: boolean) =>
  open
    ? ({ whiteSpace: 'pre-line', maxHeight: '28vh', overflowY: 'auto', pointerEvents: 'auto' } as const)
    : ({ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const);

/** The video's topic, title and description. The description opens on "More". */
export default function LearningCaption({ card, topicLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Stack spacing={0.75}>
      {(topicLabel || card.watched_by_me) && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {topicLabel && <Chip size="small" label={topicLabel} sx={glassChip} />}
          {card.watched_by_me && (
            <Chip
              data-testid={`learning-watched-${card.id}`}
              icon={<CheckCircleIcon />}
              label={t('mweb.tutorials.watched')}
              aria-label={t('mweb.tutorials.watchedA11y')}
              size="small"
              sx={(theme) => ({ ...glassChip(theme), bgcolor: 'success.main' })}
            />
          )}
        </Stack>
      )}
      <Typography component="h2" variant="h6" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
        {card.title}
      </Typography>
      {card.description && (
        <Box>
          <Typography variant="body2" id={`learning-text-${card.id}`} sx={{ opacity: 0.9, ...textSx(open) }}>
            {card.description}
          </Typography>
          <Box
            component="button"
            type="button"
            aria-expanded={open}
            aria-controls={`learning-text-${card.id}`}
            onClick={() => setOpen((shown) => !shown)}
            data-testid={`learning-more-text-${card.id}`}
            sx={{ border: 0, p: 0, mt: 0.25, minHeight: '24px !important', bgcolor: 'transparent', color: 'common.white', font: 'inherit', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }}
          >
            {open ? t('mweb.tutorials.showLess') : t('mweb.tutorials.showMore')}
          </Box>
        </Box>
      )}
    </Stack>
  );
}
