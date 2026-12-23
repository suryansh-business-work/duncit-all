import { Alert, Box, Chip, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { useTranslation } from '../../i18n/useTranslation';
import type { GlobalSearchAiData } from './types';

/** What the AI understood (the words it searched for) and its short answer, above the results. */
export function AiAnswer({ result }: Readonly<{ result: GlobalSearchAiData }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} sx={{ px: 1.5, pb: 1.5 }} data-testid="global-search-ai-answer">
      {result.summary && (
        <Alert icon={<AutoAwesomeIcon fontSize="small" />} severity="info" variant="outlined" data-testid="global-search-ai-summary">
          {result.summary}
        </Alert>
      )}
      {result.interpreted.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('shell.globalSearch.aiSearchedFor')}
          </Typography>
          {result.interpreted.map((term) => (
            <Chip key={term} size="small" label={term} />
          ))}
        </Box>
      )}
    </Stack>
  );
}
