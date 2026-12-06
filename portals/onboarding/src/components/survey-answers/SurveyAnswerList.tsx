import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SurveyAnswerItem } from './queries';

interface Props {
  items: readonly SurveyAnswerItem[];
  /** True while the answers are still being fetched. */
  loading?: boolean;
  /** Heading above the answers. Omit to render the list bare. */
  title?: string;
}

/**
 * The read-only question → answer list. Shared by the account-backed
 * `SurveyAnswers` (which fetches the user's responses) and a website guest's
 * meeting, whose answers ride on the meeting row itself.
 */
export default function SurveyAnswerList({ items, loading = false, title }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box data-testid="survey-answers">
      {title && (
        <Typography
          variant="caption"
          sx={{
            color: 'text.secondary',
            fontWeight: 700,
            display: 'block',
          }}>
          {title}
        </Typography>
      )}
      {loading && items.length === 0 && (
        <Stack
          sx={{
            alignItems: 'center',
            py: 2,
          }}>
          <CircularProgress size={22} aria-label={t('shell.a11y.loading')} />
        </Stack>
      )}
      {!loading && items.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('onboarding.surveys.noSurveyAnswersOnFile')}
        </Typography>
      )}
      <Stack spacing={0.75} sx={{ mt: 0.5 }}>
        {items.map((it) => (
          <Box key={`${it.label}-${it.answer}`}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {it.label}
            </Typography>
            <Typography variant="body2">{it.answer || '—'}</Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
