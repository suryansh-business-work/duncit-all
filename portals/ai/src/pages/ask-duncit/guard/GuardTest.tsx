import { useLazyQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { AskDuncitGuardTestForm, type AskDuncitGuardTestValues } from '../../../forms/ask-duncit-guard-test';
import { ASK_DUNCIT_GUARD_TEST } from '../shared/accessQueries';
import type { GuardVerdict } from '../shared/accessTypes';

type Translate = ReturnType<typeof useTranslation>['t'];

const outcome = (verdict: GuardVerdict, t: Translate) => {
  if (verdict.blocked) return { severity: 'error' as const, text: t('ai.askDuncit.guard.testBlocked') };
  if (verdict.rules.length) return { severity: 'warning' as const, text: t('ai.askDuncit.guard.testFlagged') };
  return { severity: 'success' as const, text: t('ai.askDuncit.guard.testClean') };
};

/** Try a message against the saved rules, without sending it to anyone. */
export default function GuardTest() {
  const { t } = useTranslation();
  const [check, { data, loading, error }] = useLazyQuery<{ askDuncitGuardTest: GuardVerdict }>(ASK_DUNCIT_GUARD_TEST, { fetchPolicy: 'network-only' });
  const verdict = data?.askDuncitGuardTest;
  const result = verdict ? outcome(verdict, t) : null;

  const onSubmit = async ({ text }: AskDuncitGuardTestValues) => {
    // A failure is shown from the query's own state below.
    await check({ variables: { text } }).catch(() => undefined);
  };

  return (
    <Card variant="outlined" component="section">
      <CardContent>
        <Stack sx={{ gap: 1.5 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {t('ai.askDuncit.guard.test')}
          </Typography>
          <AskDuncitGuardTestForm checking={loading} onSubmit={onSubmit} />
          {error && <Alert severity="error">{t('ai.askDuncit.loadFailed')}</Alert>}
          {verdict && result && (
            <Alert severity={result.severity} data-testid="ask-duncit-guard-verdict">
              {result.text}
              {verdict.rules.length > 0 && ` ${t('ai.askDuncit.guard.testRules', { vars: { rules: verdict.rules.join(', ') } })}`}
            </Alert>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
