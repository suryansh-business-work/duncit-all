import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { buildSignupStepperLabels, signupContactLines } from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';

import { AuthField, AuthFieldCard, IdentifierField } from '@/components/AuthFields';
import { AuthLink } from '@/components/auth-link';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useContactCheck } from '@/hooks/useSignupContactCheck';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { contactLookupFrom } from '@/utils/contact-lookup';
import { formResolver } from '@/utils/form-resolver';
import { ConsentRow } from './ConsentRow';
import { makeQuickSignupSchema, quickSignupDefaults, type QuickSignupValues } from './signup.types';

export interface SignupFormProps {
  /** A name and number already known (Truecaller, or what login was given). */
  initialValues?: Partial<QuickSignupValues>;
  /** False until the policies the tick accepts have loaded. */
  ready: boolean;
  busy: boolean;
  errorMessage: string | null;
  onSubmit: (values: QuickSignupValues) => void;
}

/**
 * Joining on one screen: name, one box for a number or an address, a password
 * only for an address, the one tick and an optional referral code. mWeb twin:
 * forms/register.
 */
export function SignupForm({
  initialValues,
  ready,
  busy,
  errorMessage,
  onSubmit,
}: Readonly<SignupFormProps>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  const { minSignupAge } = useAppSettings();
  const schema = useMemo(() => makeQuickSignupSchema(t, minSignupAge), [t, minSignupAge]);
  const { control, handleSubmit } = useForm<QuickSignupValues, unknown, QuickSignupValues>({
    defaultValues: { ...quickSignupDefaults, ...initialValues },
    resolver: formResolver<QuickSignupValues>(schema),
    mode: 'onBlur',
  });
  const [referral, setReferral] = useState(() => !!initialValues?.referralCode);
  const [identifier, extension] = useWatch({ control, name: ['identifier', 'phoneExtension'] });
  const contact = contactLookupFrom(identifier, extension);
  // An address is the only thing that needs a password; a number gets a code.
  const byPhone = contact.channel === 'PHONE' && contact.phoneNumber !== '';
  const byEmail = contact.channel === 'EMAIL' && contact.email !== '';

  const status = useContactCheck(contact);
  const copy = buildSignupStepperLabels(t).contactCopy;
  const taken = signupContactLines(status, byPhone ? copy.phone : copy.email).error;
  const free = status === 'AVAILABLE';
  let hint: string | undefined;
  if (byPhone) hint = t('mweb.quickAuth.codeOnWhatsapp');
  else if (free) hint = t('mweb.quickAuth.emailFree');

  const submit = handleSubmit(onSubmit);

  return (
    <YStack gap={16}>
      <AuthFieldCard>
        <AuthField
          control={control}
          name="name"
          label={t('mweb.signup.nameLabel')}
          icon="person-outline"
          autoComplete="name"
          textContentType="name"
        />
        <IdentifierField
          emptyIcon="mail-outline"
          control={control}
          name="identifier"
          dialName="phoneExtension"
          hint={hint}
          hintTone={free && !byPhone ? 'success' : 'muted'}
          errorText={taken}
          trailing={free ? <MaterialIcons name="check" size={20} color={success} /> : undefined}
        />
        {byEmail ? (
          <AuthField
            control={control}
            name="password"
            label={t('mweb.auth.passwordLabel')}
            icon="lock-outline"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            hint={t('mweb.quickAuth.passwordRule')}
          />
        ) : null}
        {referral ? (
          <AuthField
            control={control}
            name="referralCode"
            label={t('mweb.signup.referralLabel')}
            icon="card-giftcard"
            autoCapitalize="characters"
            autoCorrect={false}
            hint={t('mweb.signup.referralHint')}
          />
        ) : null}
      </AuthFieldCard>
      <ConsentRow control={control} name="consent" minAge={minSignupAge} />
      {errorMessage ? (
        <Text testID="signup-error" role="alert" fontSize={14} color="$danger">
          {errorMessage}
        </Text>
      ) : null}
      <PrimaryButton
        radius={radii.lg}
        testID="signup-submit"
        label={byPhone ? t('mweb.quickAuth.sendWhatsappCode') : t('mweb.quickAuth.createAccount')}
        loading={busy}
        disabled={busy || !ready || status === 'TAKEN'}
        onPress={submit}
      />
      {referral ? null : (
        <AuthLink
          testID="signup-have-referral"
          label={t('mweb.quickAuth.haveReferral')}
          onPress={() => setReferral(true)}
        />
      )}
    </YStack>
  );
}
