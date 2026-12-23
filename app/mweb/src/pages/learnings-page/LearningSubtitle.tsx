import { Box, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { glass } from './glass';

interface Props {
  id: string;
  /** The subtitle at the playhead; null between lines. */
  line: string | null;
}

/**
 * The subtitle, at the bottom of the video right above its controls. A polite
 * live region, so a screen reader reads each new line without cutting into what
 * it is saying. Its two lines keep their room, so nothing above them jumps.
 * Native twin: TutorialSubtitle.
 */
export default function LearningSubtitle({ id, line }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box data-testid={`learning-subtitle-${id}`} aria-live="polite" aria-label={t('mweb.tutorials.captions')} sx={{ display: 'grid', alignContent: 'end', textAlign: 'center', minHeight: 48, px: 1.5 }}>
      {line && (
        <Typography
          component="p"
          variant="body2"
          sx={(theme) => ({ ...glass(theme), justifySelf: 'center', px: 1.25, py: 0.5, borderRadius: 1, whiteSpace: 'pre-line', fontWeight: 600, color: 'common.white' })}
        >
          {line}
        </Typography>
      )}
    </Box>
  );
}
