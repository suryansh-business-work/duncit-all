import { Alert, Button, Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';

import ExternalSurveyResponseCard from './ExternalSurveyResponseCard';
import type { ExternalSurveyRecord } from './queries';

interface Props {
  responses: ExternalSurveyRecord[] | undefined;
  loading: boolean;
  error?: { message: string } | null;
  onRetry: () => void;
  /** What to say when there is nothing: the lead tab and the user page word it for their own reader. */
  emptyText: string;
  testId: string;
}

/**
 * A list of verified external survey responses with its loading, error (with a
 * retry) and empty states — shared by the CRM lead tab and the Admin user page.
 */
export default function ExternalSurveysView({ responses, loading, error, onRetry, emptyText, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  if (loading && !responses) return <QueryGuard loading spinnerSx={{ py: 4 }} />;
  // A failed read is not "no answers": saying so would be untrue.
  if (error && !responses) {
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            {t('shell.common.retry')}
          </Button>
        }
      >
        {error.message || t('externalSurveyRecords.loadFailed')}
      </Alert>
    );
  }
  if (!responses?.length) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
        {emptyText}
      </Typography>
    );
  }
  return (
    <Stack spacing={1.5} data-testid={testId}>
      {responses.map((response, index) => (
        <ExternalSurveyResponseCard key={response.id} response={response} defaultExpanded={index === 0} />
      ))}
    </Stack>
  );
}
