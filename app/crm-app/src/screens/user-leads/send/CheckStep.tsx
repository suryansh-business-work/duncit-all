import { useEffect } from 'react';
import { Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StatGrid } from '@/components/StatGrid';
import { StateView } from '@/components/StateView';
import { SURFACE } from '@/components/surface';
import type { BroadcastPreview } from '@/features/wa-leads/types';
import { reasonText } from '@/features/wa/reasonText';
import type { WaSelectionInput } from '@/generated/graphql/graphql';
import { CrmAppWaPreviewBroadcastDocument } from '@/graphql/waBroadcasts';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';

interface Props {
  selection: WaSelectionInput;
  text: string;
  /** The account it goes out from; null for the first connected one. */
  accountId: string | null;
  /** Told how many people would get the message, once the server has counted them. */
  onEligible: (count: number) => void;
}

/** Codes for who is left out, with how many of them. */
const leftOut = (preview: BroadcastPreview) =>
  [
    { code: 'OPTED_OUT', count: preview.opted_out },
    { code: 'DO_NOT_CAMPAIGN', count: preview.do_not_campaign },
    { code: 'COOLDOWN', count: preview.cooldown },
    { code: 'NOT_ON_WHATSAPP', count: preview.not_on_whatsapp },
  ].filter((item) => item.count > 0);

function Preview({ preview }: Readonly<{ preview: BroadcastPreview }>) {
  const { t } = useTranslation();
  const out = leftOut(preview);
  return (
    <YStack gap="$3">
      <StatGrid
        items={[
          { key: 'eligible', label: t('crmWaLeads.send.willGet'), value: preview.eligible },
          { key: 'blocked', label: t('crmWaLeads.send.leftOut'), value: preview.blocked },
          {
            key: 'first',
            label: t('crmWaLeads.send.firstContacts'),
            value: preview.first_contacts,
          },
          { key: 'days', label: t('crmWaLeads.send.days'), value: preview.days },
        ]}
      />
      {preview.eligible > 0 ? (
        <Text>
          {t('crmWaLeads.send.pace', {
            count: preview.days,
            vars: { perDay: preview.per_day },
          })}
        </Text>
      ) : null}
      {out.length > 0 ? (
        <Card title={t('crmWaLeads.send.whyLeftOut')} testID="wa-left-out">
          {out.map((item) => (
            <Text key={item.code}>
              {t('crmWaLeads.send.leftOutRow', {
                vars: { reason: reasonText(t, item.code), count: item.count },
              })}
            </Text>
          ))}
        </Card>
      ) : null}
      {preview.eligible === 0 ? (
        <StatusBox tone="danger" message={t('crmWaLeads.send.nobody')} testID="wa-nobody" />
      ) : null}
      {preview.warnings.length > 0 ? (
        <TabAlert tone="warning" testID="wa-send-warnings">
          {preview.warnings.map((code) => (
            <Text key={code} color="$warning">
              {reasonText(t, code)}
            </Text>
          ))}
        </TabAlert>
      ) : null}
      {preview.sample.length > 0 ? (
        <YStack gap="$2">
          <Text fontWeight="700" role="heading">
            {t('crmWaLeads.send.samples')}
          </Text>
          {preview.sample.map((item) => (
            <YStack key={item.phone} {...SURFACE} gap="$1" testID={`wa-sample-${item.phone}`}>
              <Text color="$muted" fontSize="$2">
                {[item.name, `+${item.phone}`].filter(Boolean).join(' · ')}
              </Text>
              <Text>{item.text}</Text>
            </YStack>
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}

/** Step 2: who gets the message, who is left out and why, how long it takes, and how it reads. */
export function CheckStep({ selection, text, accountId, onEligible }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppWaPreviewBroadcastDocument,
    { selection, text, account_id: accountId },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const preview = data?.waPreviewBroadcast ?? null;
  const eligible = preview?.eligible ?? 0;
  useEffect(() => onEligible(eligible), [eligible, onEligible]);
  if (!preview) return <StateView loading={loading} error={error} onRetry={refetch} />;
  return <Preview preview={preview} />;
}
