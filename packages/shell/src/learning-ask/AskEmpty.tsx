import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { Stack, Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';
import AskSuggestions from './AskSuggestions';

/** The chat before the first question: what it can answer from, and three questions to start with. */
export default function AskEmpty({ onPick }: Readonly<{ onPick: (question: string) => void }>) {
  const { t } = useTranslation();
  const starters = [t('learning.ask.starterOne'), t('learning.ask.starterTwo'), t('learning.ask.starterThree')];
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'flex-start', py: 1 }} data-testid="learning-ask-empty">
      <AutoAwesomeIcon color="primary" aria-hidden />
      <Typography variant="subtitle1" component="p">
        {t('learning.ask.emptyTitle')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('learning.ask.emptyBody')}
      </Typography>
      <AskSuggestions label={t('learning.ask.startersLabel')} suggestions={starters} disabled={false} onPick={onPick} />
    </Stack>
  );
}
