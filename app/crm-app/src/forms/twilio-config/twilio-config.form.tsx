import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { CRM_CALL_PROVIDER_FIELD_KEYS, type CrmCallProvider } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { TextField } from '@/components/TextField';
import { CARRIER_ACCOUNT_FIELD, CARRIER_COPY } from '@/features/twilio/twilioConfig';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { makeTwilioConfigSchema, type TwilioConfigValues } from './twilio-config.types';

interface Props {
  /** Whose settings these are; Twilio by default. */
  provider?: CrmCallProvider;
  initial: TwilioConfigValues;
  /** A token is stored, so a blank field keeps it. */
  tokenSaved: boolean;
  onSave: (values: TwilioConfigValues) => Promise<void>;
  /** Tests the saved entry against the carrier; offered once there is one. */
  onTest?: () => Promise<void>;
  testing?: boolean;
  /** What the last save or test said. */
  result?: { message: string; ok: boolean } | null;
}

/** A carrier's account, auth token and numbers for the call line, saved from the app. */
export function TwilioConfigForm({
  provider = 'TWILIO',
  initial,
  tokenSaved,
  onSave,
  onTest,
  testing = false,
  result,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = CARRIER_COPY[provider];
  const accountLabelKey = CRM_CALL_PROVIDER_FIELD_KEYS[provider][CARRIER_ACCOUNT_FIELD[provider]];
  const resolver = useMemo(
    () => formResolver<TwilioConfigValues>(makeTwilioConfigSchema(t, tokenSaved)),
    [t, tokenSaved],
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { control, handleSubmit, formState } = useForm<TwilioConfigValues, any, TwilioConfigValues>(
    {
      defaultValues: initial,
      resolver,
      mode: 'onTouched',
    },
  );
  const footer = (
    <XStack flex={1} gap="$2">
      {onTest ? (
        <YStack flex={1}>
          <DuncitButton
            label={t('crmApp.twilio.test')}
            onPress={() => fireAndForget(onTest(), logs.crmApp, 'crm-app/TwilioConfigForm', 'test')}
            loading={testing}
            variant="outline"
            fullWidth
            testID="twilio-test"
          />
        </YStack>
      ) : null}
      <YStack flex={1}>
        <DuncitButton
          label={t('crmApp.twilio.save')}
          onPress={handleSubmit(onSave)}
          loading={formState.isSubmitting}
          fullWidth
          testID="twilio-save"
        />
      </YStack>
    </XStack>
  );
  return (
    <FormLayout footer={footer}>
      <TextField
        control={control}
        name="account"
        label={accountLabelKey ? t(accountLabelKey) : CARRIER_ACCOUNT_FIELD[provider]}
        hint={t(copy.accountHint)}
        autoComplete="off"
        testID="twilio-account-sid"
      />
      <TextField
        control={control}
        name="auth_token"
        label={t('crm.call.fieldAuthToken')}
        hint={tokenSaved ? t('crmApp.twilio.tokenSaved') : undefined}
        secure
        autoComplete="off"
        testID="twilio-auth-token"
      />
      <TextField
        control={control}
        name="phone_number"
        label={t('crm.call.fieldPhoneNumber')}
        hint={t(copy.phoneHint)}
        keyboardType="phone-pad"
        testID="twilio-phone-number"
      />
      <TextField
        control={control}
        name="agent_phone_number"
        label={t('crmApp.twilio.agentNumber')}
        hint={t(copy.agentHint)}
        keyboardType="phone-pad"
        testID="twilio-agent-number"
      />
      {result ? (
        <Text
          color={result.ok ? '$success' : '$danger'}
          role={result.ok ? undefined : 'alert'}
          aria-live="polite"
          testID="twilio-result"
        >
          {result.message}
        </Text>
      ) : null}
    </FormLayout>
  );
}
