import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import type { SocialProvider } from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';

import { AuthField, AuthFieldCard } from '@/components/AuthFields';
import { AuthChip, AuthLink } from '@/components/auth-link';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import { ConsentRow } from './ConsentRow';
import {
  makeSocialSignupSchema,
  socialSignupDefaults,
  type SocialSignupValues,
} from './signup.types';

export interface SocialSignupFormProps {
  provider: SocialProvider;
  email: string;
  /** The name the provider shared, when it shared one. */
  providedName?: string;
  ready: boolean;
  busy: boolean;
  errorMessage: string | null;
  onChange: () => void;
  onSubmit: (values: SocialSignupValues) => void;
}

/**
 * Google or Apple proved the address, so what is left is the one tick. A name is
 * asked only of an Apple account that shared none the rules accept: Google's
 * signup takes its name from the credential itself, so there is nothing to ask.
 */
export function SocialSignupForm({
  provider,
  email,
  providedName = '',
  ready,
  busy,
  errorMessage,
  onChange,
  onSubmit,
}: Readonly<SocialSignupFormProps>) {
  const { t } = useTranslation();
  const { minSignupAge } = useAppSettings();
  const full = useMemo(() => makeSocialSignupSchema(t, minSignupAge), [t, minSignupAge]);
  // Decided once: the box must not vanish while the name is being typed into it.
  const [askName] = useState(
    () => provider === 'APPLE' && !full.shape.name.safeParse(providedName).success,
  );
  const schema = askName ? full : full.omit({ name: true });
  const { control, handleSubmit } = useForm<SocialSignupValues, unknown, SocialSignupValues>({
    defaultValues: { ...socialSignupDefaults, name: providedName },
    resolver: formResolver<SocialSignupValues>(schema),
    mode: 'onBlur',
  });
  const [referral, setReferral] = useState(false);
  const providerName =
    provider === 'APPLE' ? t('mweb.auth.appleShort') : t('mweb.auth.googleShort');
  // The schema without a name drops it from what it returns; the provider's stands.
  const submit = handleSubmit((values) =>
    onSubmit({ ...values, name: values.name ?? providedName }),
  );

  return (
    <YStack gap={16}>
      <AuthChip
        value={[email, providerName].filter(Boolean).join(' · ')}
        changeLabel={t('mweb.quickAuth.change')}
        onChange={onChange}
      />
      {askName || referral ? (
        <AuthFieldCard>
          {askName ? (
            <AuthField
              control={control}
              name="name"
              label={t('mweb.signup.nameLabel')}
              icon="person-outline"
              autoComplete="name"
              textContentType="name"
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
      ) : null}
      <ConsentRow control={control} name="consent" minAge={minSignupAge} />
      {errorMessage ? (
        <Text testID="signup-error" role="alert" fontSize={14} color="$danger">
          {errorMessage}
        </Text>
      ) : null}
      <PrimaryButton
        radius={radii.lg}
        testID="social-signup-submit"
        label={t('mweb.quickAuth.createAccount')}
        loading={busy}
        disabled={busy || !ready}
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
