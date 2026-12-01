import { useFieldArray, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { emptyCrmContact } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { LeadFormValues } from '@/features/leads/editor/values';

/** The lead's contacts: the first is the primary one and stays; others are added and removed, as in the portal's Contacts. */
export function ContactsEditor({ control }: Readonly<{ control: Control<LeadFormValues> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'contacts' as never });
  return (
    <YStack gap="$3">
      {fields.map((row, index) => (
        <YStack
          key={row.id}
          gap="$2"
          paddingBottom="$3"
          borderBottomWidth={1}
          borderColor="$borderColor"
        >
          <XStack justifyContent="space-between" alignItems="center">
            <Text fontWeight="700">
              {index === 0
                ? t('crmApp.editor.primaryContact')
                : t('crmApp.editor.contactN', { vars: { n: index + 1 } })}
            </Text>
            {index > 0 ? (
              <DuncitButton
                label={t('crmApp.editor.removeContact')}
                accessibilityLabel={`${t('crmApp.editor.removeContact')} ${index + 1}`}
                onPress={() => remove(index)}
                variant="ghost"
                tone="danger"
                size="sm"
                testID={`contact-remove-${index}`}
              />
            ) : null}
          </XStack>
          <TextField
            control={control}
            name={`contacts.${index}.name`}
            label={t('shell.common.name')}
            testID={`contact-${index}-name`}
          />
          <TextField
            control={control}
            name={`contacts.${index}.role`}
            label={t('crm.forms.roleDesignation')}
            testID={`contact-${index}-role`}
          />
          <TextField
            control={control}
            name={`contacts.${index}.mobile_number`}
            label={t('crm.forms.mobileNumber')}
            keyboardType="phone-pad"
            testID={`contact-${index}-mobile`}
          />
          <TextField
            control={control}
            name={`contacts.${index}.whatsapp_number`}
            label={t('crm.forms.whatsappNumber')}
            keyboardType="phone-pad"
            testID={`contact-${index}-whatsapp`}
          />
          <TextField
            control={control}
            name={`contacts.${index}.email`}
            label={t('shell.common.email')}
            keyboardType="email-address"
            autoComplete="email"
            testID={`contact-${index}-email`}
          />
        </YStack>
      ))}
      <DuncitButton
        label={t('crmApp.editor.addContact')}
        onPress={() => append({ ...emptyCrmContact } as never)}
        variant="outline"
        testID="contact-add"
      />
    </YStack>
  );
}
