import { Box, Chip, Stack, Typography } from '@mui/material';
import { alpha, type Theme } from '@mui/material/styles';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { useTranslation } from '../../i18n/useTranslation';
import { glass } from './glass';
import type { LearningCard } from './queries';

interface Props {
  card: LearningCard;
  topicLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const chipSx = (theme: Theme) => ({
  height: 26,
  bgcolor: alpha(theme.palette.common.white, 0.16),
  color: 'common.white',
  fontWeight: 600,
  '& .MuiChip-icon': { color: 'common.white', fontSize: 15 },
});

/** The arrow row is one wide button, so the whole title can be tapped. */
const TOGGLE_SX = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  width: '100%',
  minHeight: 40,
  border: 0,
  p: 0,
  bgcolor: 'transparent',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
} as const;

/**
 * The video's text on a dark panel, readable over any frame. The arrow makes it
 * small (the title on one line) or opens it: topic, whole title and description.
 * Native twin: TutorialCaption.
 */
export default function LearningCaption({ card, topicLabel, open, onOpenChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const textId = `learning-text-${card.id}`;
  return (
    <Stack spacing={1} sx={(theme) => ({ ...glass(theme), borderRadius: 2, px: 1.5, py: open ? 1.5 : 0.5, color: 'common.white' })}>
      {open && (topicLabel || card.watched_by_me) && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          {topicLabel && <Chip size="small" label={topicLabel} sx={chipSx} />}
          {card.watched_by_me && (
            <Chip
              data-testid={`learning-watched-${card.id}`}
              icon={<CheckCircleIcon />}
              label={t('mweb.tutorials.watched')}
              aria-label={t('mweb.tutorials.watchedA11y')}
              size="small"
              sx={(theme) => ({ ...chipSx(theme), bgcolor: 'success.main' })}
            />
          )}
        </Stack>
      )}
      <Typography component="h2" variant={open ? 'h6' : 'subtitle2'} sx={{ fontWeight: 700, lineHeight: 1.25 }}>
        <Box
          component="button"
          type="button"
          aria-expanded={open}
          aria-controls={open ? textId : undefined}
          aria-label={`${card.title}, ${open ? t('mweb.tutorials.showLess') : t('mweb.tutorials.showMore')}`}
          onClick={() => onOpenChange(!open)}
          data-testid={`learning-more-text-${card.id}`}
          sx={TOGGLE_SX}
        >
          <Box component="span" sx={{ flex: 1, minWidth: 0, ...(open ? {} : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }) }}>
            {card.title}
          </Box>
          {open ? <KeyboardArrowDownIcon /> : <KeyboardArrowUpIcon />}
        </Box>
      </Typography>
      {open && card.description && (
        <Typography variant="body2" id={textId} sx={{ whiteSpace: 'pre-line', maxHeight: 160, overflowY: 'auto', pointerEvents: 'auto' }}>
          {card.description}
        </Typography>
      )}
    </Stack>
  );
}
