import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { FormLayout } from '@/components/mobile/FormLayout';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { reasonText } from '@/features/wa/reasonText';
import type { WaSafety } from '@/features/wa/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { WaSafetyForm, type WaSafetyValues } from '@/forms/wa-safety';
import { CrmAppWaSafetyDocument, CrmAppWaSaveSafetyDocument } from '@/graphql/waOps';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { UsageBars } from './UsageBars';

const NO_VARS = {};
const SCOPE = 'crm-app/WaSafety';

/** Only what the form edits; the rest of WaSafety is today's use. */
const toValues = (s: WaSafety): WaSafetyValues => ({
  daily_limit: s.daily_limit,
  hourly_limit: s.hourly_limit,
  new_contacts_daily_limit: s.new_contacts_daily_limit,
  min_gap_seconds: s.min_gap_seconds,
  max_gap_seconds: s.max_gap_seconds,
  send_from: s.send_from,
  send_until: s.send_until,
  cooldown_days: s.cooldown_days,
  max_consecutive_failures: s.max_consecutive_failures,
  check_numbers: s.check_numbers,
  opt_out_keywords: [...s.opt_out_keywords],
  opt_out_footer: s.opt_out_footer,
  auto_pause: s.auto_pause,
  sync_messages: s.sync_messages,
});

function Warnings({ safety }: Readonly<{ safety: WaSafety }>) {
  const { t } = useTranslation();
  if (safety.reasons.length === 0) return null;
  const tone = safety.health === 'STOP' ? 'danger' : 'warning';
  return (
    <TabAlert tone={tone} testID="wa-safety-warnings">
      <Text fontWeight="700" color={`$${tone}`}>
        {t('crmWaGen.safety.warningsTitle')}
      </Text>
      {safety.reasons.map((code) => (
        <Text key={code} color={`$${tone}`}>
          {reasonText(t, code)}
        </Text>
      ))}
    </TabAlert>
  );
}

/** Sending limits: today's use, what limits sending now, and every limit in one form. */
export function WaSafetyScreen() {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppWaSafetyDocument, NO_VARS, {
    fallbackError: t('crmApp.common.loadFailed'),
  });
  const [latest, setLatest] = useState<WaSafety | null>(null);
  const [saved, setSaved] = useState(false);
  const { run, busy, error } = useWaAction('WaSafety');
  const safety = latest ?? query.data?.waSafety ?? null;

  const submit = async (input: WaSafetyValues) => {
    setSaved(false);
    const done = await run('save', async () => {
      const { waSaveSafety } = await gqlRequest(CrmAppWaSaveSafetyDocument, { input });
      setLatest(waSaveSafety);
      haptics.success();
    });
    setSaved(done);
  };

  if (!safety) {
    return (
      <YStack flex={1} padding="$4" backgroundColor="$background">
        <StateView loading={query.loading} error={query.error} onRetry={query.refetch} />
      </YStack>
    );
  }
  return (
    <FormLayout testID="wa-safety">
      <Text color="$muted">{t('crmWaGen.safety.intro')}</Text>
      <UsageBars safety={safety} />
      <Warnings safety={safety} />
      <StatusBox tone="info" message={t('crmWaGen.safety.recommended')} />
      <WaSafetyForm
        initial={toValues(safety)}
        error={error}
        saving={busy !== null}
        onSubmit={(values) => fireAndForget(submit(values), logs.crmApp, SCOPE, 'submit')}
      />
      {saved ? (
        <StatusBox tone="success" message={t('crmWaGen.safety.saved')} testID="wa-safety-saved" />
      ) : null}
    </FormLayout>
  );
}
