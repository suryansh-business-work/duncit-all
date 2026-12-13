import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  id: string;
  /** The subtitle at the playhead; null between lines. */
  line: string | null;
}

/**
 * The subtitle over a Learnings video. A polite live region, so a screen reader
 * reads each new line without cutting into what it is saying. Native twin: TutorialSubtitle.
 */
export default function LearningSubtitle({ id, line }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box data-testid={`learning-subtitle-${id}`} aria-live="polite" aria-label={t('mweb.tutorials.captions')} sx={{ textAlign: 'center', minHeight: 24 }}>
      {line && (
        <Typography
          component="span"
          variant="body2"
          sx={(theme) => ({
            display: 'inline',
            px: 1,
            py: 0.25,
            borderRadius: 1,
            whiteSpace: 'pre-line',
            boxDecorationBreak: 'clone',
            WebkitBoxDecorationBreak: 'clone',
            color: 'common.white',
            bgcolor: alpha(theme.palette.common.black, 0.65),
          })}
        >
          {line}
        </Typography>
      )}
    </Box>
  );
}
