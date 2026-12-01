import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList } from 'react-native';
import { Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { ListControls, useServerList } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { useRunningJobs } from '@/features/background-jobs/useBackgroundJobs';
import { ListToolsButton } from '@/features/list-tools';
import { EmailVerifyForm, type EmailVerifyValues } from '@/forms/email-verify';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import {
  CrmAppEmailVerificationsDocument,
  CrmAppVerifyEmailDocument,
} from '@/graphql/emailVerification';
import { PAGE_SIZE } from '@/hooks/usePagedSearch';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';
import { BulkCheckCard } from './BulkCheckCard';
import { historyColumns, historyFields, type HistoryRowData } from './historyFields';
import { HistoryRow } from './HistoryRow';
import { VerificationResult, type Verification } from './VerificationResult';

const SCOPE = 'crm-app/EmailVerifier';
/** How often the history is read again while a bulk check is running. */
const HISTORY_POLL_MS = 5000;

const fetchHistory = async (query: TableQueryInput) => {
  const { crmEmailVerificationsTable } = await gqlRequest(CrmAppEmailVerificationsDocument, {
    query,
  });
  return { rows: crmEmailVerificationsTable.rows, total: crmEmailVerificationsTable.total };
};

/**
 * CRM › Tools › Email Verifier: check one address now (the verdict and the
 * facts behind it) or every address in a file, and every check so far,
 * searched, sorted and filtered — the portal page.
 */
export function EmailVerifierScreen() {
  const { t } = useTranslation();
  const [result, setResult] = useState<Verification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fields = useMemo(() => historyFields(t), [t]);
  const columns = useMemo(() => historyColumns(t), [t]);
  const history = useServerList<HistoryRowData>({
    id: 'crm-email-verifications',
    label: t('crm.emailVerifier.historyTitle'),
    table: 'crmEmailVerificationsTable',
    fetchRows: fetchHistory,
    columns,
    scope: SCOPE,
  });
  const { refresh, reload } = history;

  // While a bulk check runs its rows land in the history as they are checked; someone reading
  // further down keeps their place. The one that ends is read once more.
  const running = useRunningJobs('EMAIL_VERIFY');
  usePoll(refresh, HISTORY_POLL_MS, running > 0 && history.rows.length <= PAGE_SIZE, SCOPE);
  const wasRunning = useRef(running);
  useEffect(() => {
    if (running < wasRunning.current) reload();
    wasRunning.current = running;
  }, [running, reload]);

  const check = async ({ email }: EmailVerifyValues) => {
    setError(null);
    try {
      const { crmVerifyEmail } = await gqlRequest(CrmAppVerifyEmailDocument, { email });
      setResult(crmVerifyEmail);
      reload();
    } catch (err) {
      setError(errorMessage(err, t('crmApp.emailVerifier.failed')));
    }
  };

  return (
    <FlatList
      data={history.rows}
      keyExtractor={(row) => row.id}
      onEndReached={history.loadMore}
      onEndReachedThreshold={0.4}
      {...history.pull}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 8 }}
      testID="email-history"
      ListHeaderComponent={
        <YStack gap="$3" marginBottom="$2">
          <Card title={t('crm.emailVerifier.singleTitle')}>
            <Text color="$muted" fontSize="$2">
              {t('crm.emailVerifier.singleSubtitle')}
            </Text>
            <EmailVerifyForm onSubmit={check} />
            {error ? (
              <Text color="$danger" role="alert" testID="email-verify-error">
                {error}
              </Text>
            ) : null}
            {result ? <VerificationResult result={result} /> : null}
          </Card>
          <BulkCheckCard running={running} />
          <Text fontSize="$6" fontWeight="800" role="heading">
            {t('crm.emailVerifier.historyTitle')}
          </Text>
          <ListControls
            fields={fields}
            controls={history.controls}
            searchPlaceholder={t('crm.emailVerifier.historySearch')}
            trailing={
              <ListToolsButton
                source={history.source}
                onChanged={reload}
                testID="email-verify-tools"
              />
            }
            testID="email-verify"
          />
        </YStack>
      }
      renderItem={({ item }) => <HistoryRow row={item} />}
      ListEmptyComponent={
        <StateView
          loading={history.loading}
          error={history.error}
          empty={t('crm.emailVerifier.historyEmpty')}
          onRetry={reload}
        />
      }
      ListFooterComponent={
        history.rows.length > 0 ? (
          <StateView loading={history.loading} error={history.error} onRetry={reload} inline />
        ) : null
      }
    />
  );
}
