import { useMemo } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useForm } from 'react-hook-form';
import { Separator, Text, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ProviderField } from '@/components/ProviderField';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { AuthAlert } from '@/screens/auth/AuthAlert';
import { formResolver } from '@/utils/form-resolver';
import {
  contactCallDefaults,
  makeContactCallSchema,
  type ContactCallValues,
} from './contact-call.types';

interface Props {
  /** The contact's number, which can be changed before calling. */
  to: string;
  error: string | null;
  /** Call through the picked provider. */
  onSubmit: (values: ContactCallValues) => Promise<void>;
  /** Call the same number on the CRM call line instead (recorded, with controls and a transcript). */
  onCallLine: (to: string) => void;
}

/** Calling a contact: the provider and the number (the portal's compose window), or the CRM call line. */
export function ContactCallForm({ to, error, onSubmit, onCallLine }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const resolver = useMemo(() => formResolver<ContactCallValues>(makeContactCallSchema(t)), [t]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<ContactCallValues, any, ContactCallValues>({
    defaultValues: contactCallDefaults(to),
    resolver,
    mode: 'onTouched',
  });
  const { control, handleSubmit } = form;
  const { isSubmitting } = form.formState;
  return (
    <YStack gap="$3">
      {error ? <AuthAlert message={error} testID="contact-call-error" /> : null}
      <ProviderField
        control={control}
        name="provider_id"
        type="TWILIO_CALL"
        testID="contact-call"
      />
      <TextField
        control={control}
        name="to"
        label={t('crm.compose.toNumber')}
        keyboardType="phone-pad"
        testID="contact-call-to"
      />
      <DuncitButton
        label={isSubmitting ? t('crm.compose.sending') : t('crm.compose.startCall')}
        onPress={handleSubmit(onSubmit)}
        loading={isSubmitting}
        icon={<MaterialIcons name="phone" size={20} color={theme.onPrimary?.val} />}
        fullWidth
        testID="contact-call-start"
      />
      <Separator borderColor="$borderColor" />
      <Text color="$muted" fontSize="$2">
        {t('crm.call.introCarrier')}
      </Text>
      <DuncitButton
        label={t('crmApp.call.recordedCall')}
        onPress={handleSubmit(({ to: number }) => onCallLine(number))}
        variant="outline"
        disabled={isSubmitting}
        icon={<MaterialIcons name="phone-in-talk" size={20} color={theme.accentText?.val} />}
        fullWidth
        testID="contact-call-line"
      />
    </YStack>
  );
}
