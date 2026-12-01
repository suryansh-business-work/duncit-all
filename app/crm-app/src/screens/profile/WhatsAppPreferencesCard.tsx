import { useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { whatsappCategoryCopy } from '@duncit/i18n';

import { useSwitchSave } from '@/features/profile/useSwitchSave';
import {
  CrmAppMyWhatsappPreferenceDocument,
  CrmAppSetMyWhatsappPreferenceDocument,
} from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { gqlRequest } from '@/services/graphql.client';
import { CategorySwitches } from './CategorySwitches';
import { PreferenceCard } from './PreferenceCard';

type WhatsAppSheet = ResultOf<typeof CrmAppMyWhatsappPreferenceDocument>['myWhatsappPreference'];

const NO_VARS = {};

/**
 * Which WhatsApp messages this account receives. With no number to send to the
 * switches still show, so a choice can be made before the first message.
 */
export function WhatsAppPreferencesCard() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppMyWhatsappPreferenceDocument, NO_VARS);
  const [answer, setAnswer] = useState<WhatsAppSheet | null>(null);
  const save = useSwitchSave('whatsappPreference');
  const sheet = answer ?? query.data?.myWhatsappPreference ?? null;
  const reachable = sheet?.reachable ?? true;
  const subtitle =
    reachable && sheet?.destination
      ? t('whatsappPreference.subtitle', { vars: { destination: sheet.destination } })
      : undefined;

  return (
    <PreferenceCard
      title={t('shell.profile.notifications.whatsappTitle')}
      description={subtitle}
      loaded={sheet !== null}
      loading={query.loading}
      failed={Boolean(query.error)}
      loadFailedText={t('whatsappPreference.loadFailed')}
      onRetry={() =>
        fireAndForget(query.refetch(), logs.crmApp, 'crm-app/WhatsAppPreferencesCard', 'refetch')
      }
      save={save}
      savedText={t('whatsappPreference.saved')}
      saveFailedText={t('whatsappPreference.saveFailed')}
      testID="profile-whatsapp-preferences"
    >
      {reachable ? null : (
        <TabAlert tone="info" testID="whatsapp-no-number">
          <Text color="$info" fontWeight="700">
            {t('whatsappPreference.noNumberTitle')}
          </Text>
          <Text color="$info">{t('whatsappPreference.noNumberBody')}</Text>
        </TabAlert>
      )}
      <CategorySwitches
        categories={sheet?.categories ?? []}
        copyOf={(category) => whatsappCategoryCopy(t, category)}
        alwaysOnLabel={t('whatsappPreference.alwaysOn')}
        save={save}
        onChange={async (category, enabled) => {
          const result = await gqlRequest(CrmAppSetMyWhatsappPreferenceDocument, {
            category,
            enabled,
          });
          setAnswer(result.setMyWhatsappPreference);
        }}
        testID="whatsapp-preference"
      />
    </PreferenceCard>
  );
}
