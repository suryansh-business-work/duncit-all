import { useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import {
  CrmAppChannelsForm,
  toCrmAppChannelsForm,
  type CrmAppChannelsValues,
} from '@/forms/crm-app-channels';
import {
  CrmAppBuildChannelsDocument,
  CrmAppUpdateBuildChannelsDocument,
} from '@/graphql/crmAppSettings';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

type BuildSettings = ResultOf<typeof CrmAppBuildChannelsDocument>['crmAppBuildSettings'];

const NO_VARS = {};

/**
 * Build announcements on Slack, as the CRM portal's CRM Mobile App › Settings
 * shows them: which channel each new Duncit CRM build is published to,
 * production and staging apart. Nothing to pick until Slack is connected.
 */
export function BuildChannelsCard() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppBuildChannelsDocument, NO_VARS);
  // A save answers with everything, so nothing is read again.
  const [answer, setAnswer] = useState<BuildSettings | null>(null);
  const [result, setResult] = useState<{ message: string; ok: boolean } | null>(null);
  const settings = answer ?? query.data?.crmAppBuildSettings ?? null;
  const initial = useMemo(() => (settings ? toCrmAppChannelsForm(settings) : null), [settings]);

  const save = async (values: CrmAppChannelsValues) => {
    setResult(null);
    try {
      const { updateCrmAppBuildSettings } = await gqlRequest(CrmAppUpdateBuildChannelsDocument, {
        input: values,
      });
      haptics.success();
      setAnswer(updateCrmAppBuildSettings);
      setResult({ message: t('crm.downloadApp.settings.saved'), ok: true });
    } catch (err) {
      haptics.error();
      setResult({ message: errorMessage(err, t('crmApp.common.saveFailed')), ok: false });
    }
  };

  return (
    <Card title={t('crm.downloadApp.settings.slackTitle')} testID="build-channels">
      <Text color="$muted" fontSize="$2">
        {t('crm.downloadApp.settings.intro')}
      </Text>
      {settings ? null : (
        <StateView
          inline
          loading={query.loading}
          error={query.error ? t('crm.downloadApp.settings.loadFailed') : null}
          onRetry={() =>
            fireAndForget(query.refetch(), logs.crmApp, 'crm-app/BuildChannelsCard', 'refetch')
          }
        />
      )}
      {settings && !settings.slack_configured ? (
        <StatusBox
          tone="info"
          message={t('crm.downloadApp.settings.slackNotConnected')}
          testID="build-channels-not-connected"
        />
      ) : null}
      {settings?.channels_error ? (
        <StatusBox
          tone="warning"
          message={t('crm.downloadApp.settings.channelsFailed', {
            vars: { reason: settings.channels_error },
          })}
          testID="build-channels-failed"
        />
      ) : null}
      {settings?.slack_configured && initial ? (
        <CrmAppChannelsForm initial={initial} channels={settings.channels} onSubmit={save} />
      ) : null}
      {result ? (
        <Text
          role={result.ok ? 'status' : 'alert'}
          aria-live="polite"
          color={result.ok ? '$success' : '$danger'}
          fontWeight="600"
          testID="build-channels-result"
        >
          {result.message}
        </Text>
      ) : null}
    </Card>
  );
}
