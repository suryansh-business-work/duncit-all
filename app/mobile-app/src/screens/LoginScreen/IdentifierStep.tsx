import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import { PRESS_STYLE } from '@duncit/buttons-native';
import {
  identifierDefaults,
  makeIdentifierSchema,
  type IdentifierValues,
} from '@duncit/forms/schemas';
import type { SocialCredential } from '@duncit/utils';
import { radii } from '@duncit/auth-tokens';

import { AuthDivider } from '@/components/AuthDivider';
import { AuthFieldCard, IdentifierField } from '@/components/AuthFields';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SocialRoundButtons } from '@/components/SocialRoundButtons';
import { useSignupWords } from '@/hooks/useSignupWords';
import { useTranslation } from '@/hooks/useTranslation';
import { isContactFree, type ContactLookup } from '@/services/auth.service';
import { contactLookupFrom } from '@/utils/contact-lookup';
import { formResolver } from '@/utils/form-resolver';

interface Props {
  socialLoading: boolean;
  onSocialCredential: (credential: SocialCredential) => void;
  onSocialError: (message: string) => void;
  /** The box is answered; `isNew` when nobody on Duncit holds it yet. */
  onContact: (contact: ContactLookup, isNew: boolean) => void;
  onSignup: () => void;
}

/**
 * Sign-in, step one: one box for a mobile number or an email address, Google or
 * Apple beside it, and the way to join. mWeb twin: the login page's first step.
 */
export function IdentifierStep({
  socialLoading,
  onSocialCredential,
  onSocialError,
  onContact,
  onSignup,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const words = useSignupWords();
  const schema = useMemo(() => makeIdentifierSchema(t), [t]);
  const { control, handleSubmit } = useForm<IdentifierValues, unknown, IdentifierValues>({
    defaultValues: identifierDefaults,
    resolver: formResolver<IdentifierValues>(schema),
  });
  const [checking, setChecking] = useState(false);

  const submit = handleSubmit(async (values) => {
    const contact = contactLookupFrom(values.identifier, values.phoneExtension);
    setChecking(true);
    let isNew = false;
    try {
      isNew = await isContactFree(contact);
    } catch (error) {
      // Unknown is treated as "has an account": the next step answers for itself.
      logs.mobileApp.warn('IdentifierStep', 'isContactFree', { error });
    } finally {
      setChecking(false);
    }
    onContact(contact, isNew);
  });

  return (
    <YStack gap={16}>
      <AuthFieldCard>
        <IdentifierField
          control={control}
          name="identifier"
          dialName="phoneExtension"
          onSubmitEditing={submit}
        />
      </AuthFieldCard>
      <PrimaryButton
        radius={radii.lg}
        testID="login-continue"
        label={checking ? t('mweb.quickAuth.checking') : t('mweb.quickAuth.continue')}
        disabled={checking}
        onPress={submit}
      />
      <AuthDivider />
      <SocialRoundButtons
        intent="SIGN_IN"
        loading={socialLoading}
        onCredential={onSocialCredential}
        onError={onSocialError}
      />
      <XStack testID="login-signup-line" justifyContent="center" alignItems="center" gap={4}>
        <Text fontSize={14} color="$muted">
          {t('mweb.login.newHere')}
        </Text>
        <Text
          pressStyle={PRESS_STYLE.inline}
          testID="go-signup"
          role="link"
          paddingVertical={12}
          fontSize={14}
          fontWeight="700"
          color="$accent"
          onPress={onSignup}
        >
          {words.link}
        </Text>
      </XStack>
    </YStack>
  );
}
