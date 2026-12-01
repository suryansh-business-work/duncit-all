import { useMemo, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';
import { authMessageCardState, buildCommPreferenceLabels, type CommChannel } from '@duncit/utils';

import { useSwitchSave } from '@/features/profile/useSwitchSave';
import { CrmAppMyCommPreferenceDocument, CrmAppSetMyOtpChannelDocument } from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { PreferenceCard } from './PreferenceCard';
import { SwitchRow } from './SwitchRow';

type Channels = ResultOf<
  typeof CrmAppMyCommPreferenceDocument
>['myCommunicationPreference']['channels'];

const NO_VARS = {};
const SCOPE = 'crm-app/OtpChannelsCard';

/**
 * Where sign-in and verification codes may be sent: email, WhatsApp, SMS. The
 * last channel that can carry a code cannot be switched off, and one with no
 * address cannot be switched on: the shared rules every surface reads.
 */
export function OtpChannelsCard() {
  const { t } = useTranslation();
  const labels = useMemo(() => buildCommPreferenceLabels(t), [t]);
  const query = useGqlQuery(CrmAppMyCommPreferenceDocument, NO_VARS);
  const [answer, setAnswer] = useState<Channels | null>(null);
  const save = useSwitchSave('otpChannel');
  const channels = answer ?? query.data?.myCommunicationPreference.channels ?? null;

  const change = async (channel: CommChannel, enabled: boolean) => {
    const result = await gqlRequest(CrmAppSetMyOtpChannelDocument, { channel, enabled });
    setAnswer(result.setMyOtpChannel.channels);
  };

  return (
    <PreferenceCard
      title={t('shell.profile.notifications.codesTitle')}
      description={labels.authBody}
      loaded={channels !== null}
      loading={query.loading}
      failed={Boolean(query.error)}
      loadFailedText={labels.loadFailed}
      onRetry={() => fireAndForget(query.refetch(), logs.crmApp, SCOPE, 'refetch')}
      save={save}
      savedText={labels.saved}
      saveFailedText={labels.saveFailed}
      testID="profile-otp-channels"
    >
      {channels?.map((row) => {
        const card = authMessageCardState(row, labels);
        return (
          <SwitchRow
            key={row.channel}
            label={labels.channel(row.channel).name}
            description={card.note}
            checked={card.checked}
            locked={!card.canToggle}
            busy={save.busyKey === row.channel}
            onChange={(enabled) =>
              fireAndForget(
                save.run(row.channel, () => change(row.channel, enabled)),
                logs.crmApp,
                SCOPE,
                'save',
              )
            }
            testID={`otp-channel-${row.channel}`}
          />
        );
      })}
    </PreferenceCard>
  );
}
