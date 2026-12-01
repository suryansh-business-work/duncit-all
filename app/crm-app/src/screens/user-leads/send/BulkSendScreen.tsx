import { useLayoutEffect, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { announceBulkSend } from '@/features/wa-leads/leadEvents';
import { useWaAccountList } from '@/features/wa/useWaAccountList';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaOps } from '@/features/wa/useWaOps';
import { useWaBroadcastForm, waBroadcastDefaults, WaBroadcastForm } from '@/forms/wa-broadcast';
import { CrmAppWaCreateBroadcastDocument } from '@/graphql/waBroadcasts';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { WaAccountSelect } from '@/screens/wa/WaAccountSelect';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { CheckStep } from './CheckStep';
import { ConfirmStep } from './ConfirmStep';

const STEPS = [
  'crmWaLeads.send.stepMessage',
  'crmWaLeads.send.stepCheck',
  'crmWaLeads.send.stepConfirm',
] as const;
type Step = 0 | 1 | 2;
const SCOPE = 'crm-app/WaBulkSend';

/** Writes one message to many leads: the message, who gets it and who does not, then a clear yes. */
export function BulkSendScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList, 'WaBulkSend'>>();
  // Fixed by the route: who was checked is who is written to, whatever the list behind it does.
  const { selection, count } = useRoute<RouteProp<AppStackParamList, 'WaBulkSend'>>().params;
  const form = useWaBroadcastForm();
  const ops = useWaOps();
  const [step, setStep] = useState<Step>(0);
  // As the schema parsed them, so what was checked is what is sent.
  const [values, setValues] = useState(waBroadcastDefaults);
  const [eligible, setEligible] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const accounts = useWaAccountList();
  const [accountId, setAccountId] = useState<string | null>(null);
  const { run, busy, error } = useWaAction('WaBulkSend');

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('crmWaLeads.send.title', { count }) });
  }, [navigation, t, count]);

  const check = form.handleSubmit((written) => {
    setValues(written);
    setAgreed(false);
    setEligible(0);
    setStep(1);
  });
  const create = (start: boolean) =>
    run(start ? 'start' : 'draft', async () => {
      const { waCreateBroadcast } = await gqlRequest(CrmAppWaCreateBroadcastDocument, {
        input: { ...values, selection, start, ...(accountId ? { account_id: accountId } : {}) },
      });
      haptics.success();
      announceBulkSend();
      // The written message is gone for good: Back from the bulk send goes to the leads.
      navigation.replace('WaBroadcast', {
        id: waCreateBroadcast.id,
        created: start ? 'started' : 'drafted',
      });
    });
  const save = (start: boolean) =>
    fireAndForget(create(start), logs.crmApp, SCOPE, start ? 'start' : 'draft');

  const footer = (
    <>
      {step > 0 ? (
        <DuncitButton
          label={t('crmWaLeads.send.back')}
          onPress={() => setStep(step === 2 ? 1 : 0)}
          variant="ghost"
          disabled={busy !== null}
          testID="wa-send-back"
        />
      ) : null}
      {step === 0 ? (
        <DuncitButton label={t('crmWaLeads.send.next')} onPress={check} testID="wa-send-next" />
      ) : null}
      {step === 1 ? (
        <DuncitButton
          label={t('crmWaLeads.send.next')}
          onPress={() => setStep(2)}
          disabled={eligible === 0}
          testID="wa-send-next"
        />
      ) : null}
      {step === 2 ? (
        <>
          <DuncitButton
            label={t('crmWaLeads.send.saveDraft')}
            onPress={() => save(false)}
            variant="outline"
            disabled={busy === 'start'}
            loading={busy === 'draft'}
            testID="wa-send-draft"
          />
          <DuncitButton
            label={t('crmWaLeads.send.start', { count: eligible })}
            onPress={() => save(true)}
            disabled={!agreed || ops.stopped || busy === 'draft'}
            loading={busy === 'start'}
            testID="wa-send-start"
          />
        </>
      ) : null}
    </>
  );

  return (
    <FormLayout footer={footer} testID="wa-send">
      <Text color="$muted" role="status" aria-live="polite" testID="wa-send-step">
        {t('crmApp.survey.step', { vars: { step: step + 1, total: STEPS.length } })}
      </Text>
      <Text fontSize="$6" fontWeight="800" role="heading">
        {t(STEPS[step])}
      </Text>
      {step === 0 ? (
        <>
          <WaAccountSelect
            label={t('crmWaGen.accounts.sendFrom')}
            accounts={accounts}
            value={accountId}
            anyLabel={t('crmWaGen.accounts.sendFromFirst')}
            onChange={setAccountId}
            testID="wa-send-from"
          />
          <WaBroadcastForm form={form} />
        </>
      ) : null}
      {step === 1 ? (
        <CheckStep
          selection={selection}
          text={values.text}
          accountId={accountId}
          onEligible={setEligible}
        />
      ) : null}
      {step === 2 ? (
        <ConfirmStep
          name={values.name}
          eligible={eligible}
          agreed={agreed}
          stopped={ops.stopped}
          error={error}
          onAgree={setAgreed}
        />
      ) : null}
    </FormLayout>
  );
}
