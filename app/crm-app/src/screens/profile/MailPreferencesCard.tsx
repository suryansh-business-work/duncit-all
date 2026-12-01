import { useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';
import { mailCategoryCopy } from '@duncit/i18n';

import { useSwitchSave } from '@/features/profile/useSwitchSave';
import {
  CrmAppMyMailPreferencesDocument,
  CrmAppSetMyMailPreferenceDocument,
} from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { CategorySwitches } from './CategorySwitches';
import { PreferenceCard } from './PreferenceCard';

type MailSheet = ResultOf<typeof CrmAppMyMailPreferencesDocument>['myMailPreferences'];

const NO_VARS = {};

/** Which emails this account receives; what must always be sent is shown, switched on and locked. */
export function MailPreferencesCard() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppMyMailPreferencesDocument, NO_VARS);
  // A save answers with the whole sheet, so nothing is read again.
  const [answer, setAnswer] = useState<MailSheet | null>(null);
  const save = useSwitchSave('mailPreference');
  const sheet = answer ?? query.data?.myMailPreferences ?? null;

  return (
    <PreferenceCard
      title={t('shell.profile.notifications.emailTitle')}
      description={
        sheet ? t('mailPreference.subtitle', { vars: { email: sheet.email } }) : undefined
      }
      loaded={sheet !== null}
      loading={query.loading}
      failed={Boolean(query.error)}
      loadFailedText={t('mailPreference.loadFailed')}
      onRetry={() =>
        fireAndForget(query.refetch(), logs.crmApp, 'crm-app/MailPreferencesCard', 'refetch')
      }
      save={save}
      savedText={t('mailPreference.saved')}
      saveFailedText={t('mailPreference.saveFailed')}
      testID="profile-mail-preferences"
    >
      <CategorySwitches
        categories={sheet?.categories ?? []}
        copyOf={(category) => mailCategoryCopy(t, category)}
        alwaysOnLabel={t('mailPreference.alwaysOn')}
        save={save}
        onChange={async (category, enabled) => {
          const result = await gqlRequest(CrmAppSetMyMailPreferenceDocument, { category, enabled });
          setAnswer(result.setMyMailPreference);
        }}
        testID="mail-preference"
      />
    </PreferenceCard>
  );
}
