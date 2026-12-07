import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';

import { useTranslation } from '../../i18n';
import { prettyJson } from '../../labels';
import { TEST_ONBOARDING_API } from '../../queries';
import type { ApiEndpoint, ApiTestResult } from '../../types';
import ApiTestForm from './api-test.form';
import { paramsTemplate, type ApiTestValues } from './api-test.types';
import CodeBlock from '../../CodeBlock';

/**
 * Test API for one endpoint: runs it through testOnboardingApi as the signed-in
 * person and shows the masked answer. Only read-only endpoints are testable;
 * the rest need a real applicant's code, so the panel says so instead.
 */
export default function ApiTestPanel({ endpoint }: Readonly<{ endpoint: ApiEndpoint }>) {
  const { t } = useTranslation();
  const [runTest] = useMutation<{ testOnboardingApi: ApiTestResult }>(TEST_ONBOARDING_API);
  const [result, setResult] = useState<ApiTestResult | null>(null);
  const [error, setError] = useState('');

  if (!endpoint.testable) {
    return <Alert severity="info">{t('onboardingIntegrations.api.notTestable')}</Alert>;
  }

  const onSubmit = async ({ params }: ApiTestValues) => {
    setError('');
    try {
      const { data } = await runTest({ variables: { endpoint_id: endpoint.id, params: params.trim() || null } });
      setResult(data?.testOnboardingApi ?? null);
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : t('onboardingIntegrations.saveFailed'));
    }
  };

  return (
    <Stack spacing={1.5}>
      <ApiTestForm endpointId={endpoint.id} initialParams={paramsTemplate(endpoint.params)} onSubmit={onSubmit} />
      {error && <Alert severity="error">{error}</Alert>}
      {result && (
        <Box aria-live="polite" data-testid={`api-test-result-${endpoint.id}`}>
          <Alert severity={result.ok ? 'success' : 'error'} sx={{ mb: 1 }}>
            {t(result.ok ? 'onboardingIntegrations.api.ok' : 'onboardingIntegrations.api.failed', { vars: { ms: result.duration_ms } })}
            {result.error ? ` · ${result.error}` : ''}
          </Alert>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('onboardingIntegrations.api.correlation', { vars: { id: result.correlation_id } })}
          </Typography>
          {result.response && <CodeBlock text={prettyJson(result.response)} />}
        </Box>
      )}
    </Stack>
  );
}
