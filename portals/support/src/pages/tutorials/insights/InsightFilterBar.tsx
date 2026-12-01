import { useQuery } from '@apollo/client/react';
import { MenuItem, Stack, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { TUTORIAL_OPTIONS, type TutorialOptionsData } from '../queries';
import { INSIGHT_RANGES } from './useInsightFilters';

type Translate = ReturnType<typeof useTranslation>['t'];

interface Props {
  days: number;
  tutorialId: string;
  onDays: (days: number) => void;
  onTutorial: (id: string) => void;
}

/** Every key written out once, so the translation gate can see it. */
function rangeLabel(t: Translate, days: number): string {
  if (days === 7) return t('support.tutorialInsights.range7');
  if (days === 90) return t('support.tutorialInsights.range90');
  if (days === 365) return t('support.tutorialInsights.range365');
  return t('support.tutorialInsights.range28');
}

const OPTIONS_QUERY = { page: 1, page_size: 100, sort_by: 'title', sort_dir: 'asc' };

/** Which days, and all learnings or one. */
export default function InsightFilterBar({ days, tutorialId, onDays, onTutorial }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery<TutorialOptionsData>(TUTORIAL_OPTIONS, { variables: { query: OPTIONS_QUERY } });
  const options = data?.tutorialsTable.rows ?? [];
  // A learning named by the link but not listed yet must not read as "All".
  const known = !tutorialId || options.some((option) => option.id === tutorialId);
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField
        select
        size="small"
        label={t('support.tutorialInsights.videoLabel')}
        value={known ? tutorialId || 'ALL' : ''}
        onChange={(event) => onTutorial(event.target.value === 'ALL' ? '' : event.target.value)}
        sx={{ minWidth: 220 }}
        slotProps={{ htmlInput: { 'data-testid': 'tutorial-insights-learning' } }}
      >
        <MenuItem value="ALL">{t('support.tutorialInsights.allVideos')}</MenuItem>
        {options.map((option) => (
          <MenuItem key={option.id} value={option.id}>
            {option.title}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        label={t('support.tutorialInsights.rangeLabel')}
        value={String(days)}
        onChange={(event) => onDays(Number(event.target.value))}
        sx={{ minWidth: 160 }}
        slotProps={{ htmlInput: { 'data-testid': 'tutorial-insights-days' } }}
      >
        {INSIGHT_RANGES.map((range) => (
          <MenuItem key={range} value={String(range)}>
            {rangeLabel(t, range)}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
}
