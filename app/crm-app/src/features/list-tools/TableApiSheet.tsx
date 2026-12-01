import { useState } from 'react';
import { Text } from 'tamagui';
import { tableApiUrl } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { CrmAppTableApiAccessDocument } from '@/graphql/listTools';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';
import { copyText } from '@/services/clipboard';
import type { ListTable } from './listSource';

const NO_VARS = {};

/** The GET URL of the view on screen, with the person's own table API token, and Copy (the portal's GET API dialog). */
export function TableApiSheet({
  table,
  onClose,
}: Readonly<{ table: ListTable; onClose: () => void }>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<boolean | null>(null);
  const access = useGqlQuery(CrmAppTableApiAccessDocument, NO_VARS, {
    fallbackError: t('shell.table.apiLoadFailed'),
  });
  const mine = access.data?.myTableApiAccess;
  const url = mine?.base_url
    ? tableApiUrl(
        mine.base_url,
        table.name,
        table.variables,
        mine.token ?? t('shell.table.apiTokenPlaceholder'),
      )
    : '';
  const copy = async () => setCopied(await copyText(url));

  return (
    <TabSheet open title={t('shell.table.getApi')} onClose={onClose} testID="table-api-sheet">
      <Text color="$muted">{t('shell.table.apiIntro')}</Text>
      {mine ? (
        <StatusBox
          tone={mine.token ? 'warning' : 'info'}
          message={mine.token ? t('shell.table.apiTokenWarning') : t('shell.table.apiNoToken')}
        />
      ) : (
        <StateView loading={access.loading} inline error={access.error} onRetry={access.refetch} />
      )}
      {url ? (
        <Text selectable fontSize="$2" testID="table-api-url">
          {`GET ${url}`}
        </Text>
      ) : null}
      <Text color="$muted" fontSize="$2">
        {t('shell.table.apiPagination')}
      </Text>
      <Text color="$muted" fontSize="$2">
        {t('shell.table.apiHeaderHint')}
      </Text>
      {copied === null ? null : (
        <StatusBox
          tone={copied ? 'success' : 'danger'}
          message={copied ? t('shell.table.apiCopied') : t('shell.table.apiCopyFailed')}
          testID="table-api-copied"
        />
      )}
      <DuncitButton
        label={t('shell.table.apiCopy')}
        onPress={() => fireAndForget(copy(), logs.crmApp, 'crm-app/TableApi', 'copy')}
        disabled={!url}
        fullWidth
        testID="table-api-copy"
      />
    </TabSheet>
  );
}
