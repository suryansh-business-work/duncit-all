import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  loginPasswordDefaults,
  makeLoginPasswordSchema,
  type LoginPasswordValues,
} from '@duncit/forms/schemas';
import type { RecoveryHandoff } from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';

import { AuthFieldCard, AuthField } from '@/components/AuthFields';
import { AuthChip, AuthLink } from '@/components/auth-link';
import { DuncitButton } from '@/components/DuncitButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LoginForgotLink } from '@/forms/login';
import { useTranslation } from '@/hooks/useTranslation';
import { login, type ContactLookup } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth.store';
import { contactLabel } from '@/utils/contact-lookup';
import { errorCode, toErrorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  contact: ContactLookup;
  onChange: () => void;
  onUseCode: () => void;
  onForgotPassword: (recovery: RecoveryHandoff) => void;
}

/**
 * Sign-in with a password. A refused one says so under the box and puts the
 * code within reach, which also signs in an account that has no password.
 */
export function PasswordStep({ contact, onChange, onUseCode, onForgotPassword }: Readonly<Props>) {
  const { t } = useTranslation();
  const authenticate = useAuthStore((s) => s.authenticate);
  const schema = useMemo(() => makeLoginPasswordSchema(t), [t]);
  const { control, handleSubmit } = useForm<LoginPasswordValues, unknown, LoginPasswordValues>({
    defaultValues: loginPasswordDefaults,
    resolver: formResolver<LoginPasswordValues>(schema),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const byEmail = contact.channel === 'EMAIL';
  const codeLabel = byEmail
    ? t('mweb.quickAuth.emailCodeInstead')
    : t('mweb.quickAuth.sendWhatsappCode');

  const submit = handleSubmit(async ({ password }) => {
    setError(null);
    setRefused(false);
    setLoading(true);
    try {
      const result = await login({ ...contact, password });
      authenticate(result.token, result.surveyCompleted);
    } catch (e) {
      if (errorCode(e) === 'UNAUTHENTICATED') {
        setRefused(true);
        setError(t('mweb.quickAuth.wrongPassword'));
      } else {
        setError(toErrorMessage(e, t('mweb.auth.somethingWentWrong')));
      }
    } finally {
      setLoading(false);
    }
  });

  return (
    <YStack gap={16}>
      <AuthChip
        value={contactLabel(contact)}
        changeLabel={t('mweb.quickAuth.change')}
        onChange={onChange}
      />
      <AuthFieldCard>
        <AuthField
          control={control}
          name="password"
          label={t('mweb.auth.passwordLabel')}
          icon="lock-outline"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          errorText={error ?? undefined}
          onSubmitEditing={submit}
        />
      </AuthFieldCard>
      <PrimaryButton
        radius={radii.lg}
        testID="login-submit"
        label={t('mweb.quickAuth.logIn')}
        loading={loading}
        disabled={loading}
        onPress={submit}
      />
      {refused ? (
        <DuncitButton
          radius={radii.lg}
          testID="login-use-code"
          label={byEmail ? t('mweb.quickAuth.emailMeCode') : codeLabel}
          variant="outline"
          size="lg"
          fullWidth
          onPress={onUseCode}
        />
      ) : (
        <AuthLink testID="login-use-code" label={codeLabel} onPress={onUseCode} />
      )}
      <LoginForgotLink
        channel={contact.channel}
        read={() => ({
          email: contact.email,
          phoneExtension: contact.phoneExtension,
          phoneNumber: contact.phoneNumber,
        })}
        onPick={onForgotPassword}
      />
    </YStack>
  );
}
