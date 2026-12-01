import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Link, Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import { AskDuncitGuardForm, guardInput, guardValues, type AskDuncitGuardValues } from '../../../forms/ask-duncit-guard';
import PageHeader from '../shared/PageHeader';
import { ASK_DUNCIT_GUARD, UPDATE_ASK_DUNCIT_GUARD } from '../shared/accessQueries';
import type { Guard, GuardRule } from '../shared/accessTypes';
import { useCanControl } from '../shared/useCanControl';
import GuardRules from './GuardRules';
import GuardTest from './GuardTest';

/**
 * Ask Duncit › Prompt Injection — how attempts to hijack the assistant are
 * treated, every rule with whether it blocks, and a place to try a message.
 * The settings only ever add protection; the always-on rules cannot be relaxed.
 */
export default function AskDuncitGuardPage() {
  const { t } = useTranslation();
  const canControl = useCanControl();
  const { data, loading, error, refetch } = useQuery<{ askDuncitSettings: { guard: Guard }; askDuncitGuardRules: GuardRule[] }>(ASK_DUNCIT_GUARD, { fetchPolicy: 'cache-and-network' });
  const [save, saving] = useMutation(UPDATE_ASK_DUNCIT_GUARD);
  const guard = data?.askDuncitSettings.guard;
  const initialValues = useMemo(() => (guard ? guardValues(guard) : null), [guard]);

  const onSubmit = async (values: AskDuncitGuardValues) => {
    try {
      await save({ variables: { input: guardInput(values) } });
      await refetch();
      notifySuccess(t('ai.askDuncit.saved'));
    } catch (error_) {
      notifyError(parseApiError(error_) || t('ai.askDuncit.saveFailed'));
    }
  };

  return (
    <Box>
      <PageHeader
        title={t('ai.askDuncit.guard.title')}
        subtitle={t('ai.askDuncit.guard.subtitle')}
        actions={
          <Link component={RouterLink} to="/ask-duncit/violations">
            {t('ai.askDuncit.guard.violations')}
          </Link>
        }
      />
      {!canControl && <Alert severity="info" sx={{ mb: 2 }}>{t('ai.askDuncit.readOnlyControl')}</Alert>}
      <QueryGuard loading={loading && !data} error={error} errorText={t('ai.askDuncit.loadFailed')} spinnerSx={{ py: 6 }}>
        {() =>
          initialValues ? (
            <Stack sx={{ gap: 3 }}>
              <AskDuncitGuardForm initialValues={initialValues} disabled={!canControl} submitting={saving.loading} onSubmit={onSubmit} />
              <GuardTest />
              <GuardRules rules={data?.askDuncitGuardRules ?? []} />
            </Stack>
          ) : null
        }
      </QueryGuard>
    </Box>
  );
}
