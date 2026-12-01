import { useFieldArray, useFormState } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { SOCIAL_LINK_MAX, SOCIAL_NAME_MAX } from '@duncit/forms/schemas';
import { crmNestedValue } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { IconButton } from '@/components/mobile/IconButton';
import { SURFACE } from '@/components/surface';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { textOf, type LeadFieldProps } from './fieldProps';

/** "Other social links": a name the operator chooses (YouTube, Linktree) and its link, up to the shared limit. */
export function SocialLinksControl({ control }: Readonly<LeadFieldProps<'socialLinks'>>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'social_links' as never });
  const { errors } = useFormState({ control });
  // The list's own error ("Up to 20 social links"), not one of a row's.
  const listError = textOf(crmNestedValue(errors, 'social_links.root.message'));
  return (
    <YStack gap="$2" testID="lead-social_links">
      <Text color="$muted" fontSize="$2" fontWeight="700" letterSpacing={0.4}>
        {t('crm.forms.otherSocialLinks')}
      </Text>
      {fields.length === 0 ? <Text color="$muted">{t('crm.forms.noOtherSocialLinks')}</Text> : null}
      {fields.map((row, index) => (
        <YStack key={row.id} {...SURFACE} gap="$2" testID={`lead-social-${index}`}>
          <XStack alignItems="flex-end" gap="$1">
            <YStack flex={1}>
              <TextField
                control={control}
                name={`social_links.${index}.name`}
                label={t('crm.forms.socialLinkName')}
                placeholder={t('crm.forms.socialLinkNameHint')}
                maxLength={SOCIAL_NAME_MAX}
                testID={`lead-social-${index}-name`}
              />
            </YStack>
            <IconButton
              icon={{ name: 'delete' }}
              label={t('crm.forms.removeSocialLink', { vars: { index: index + 1 } })}
              onPress={() => remove(index)}
              testID={`lead-social-${index}-remove`}
            />
          </XStack>
          <TextField
            control={control}
            name={`social_links.${index}.url`}
            label={t('crm.forms.socialLinkUrl')}
            placeholder="https://"
            keyboardType="url"
            testID={`lead-social-${index}-url`}
          />
        </YStack>
      ))}
      {listError ? (
        <Text color="$danger" fontSize="$2" role="alert">
          {listError}
        </Text>
      ) : null}
      <DuncitButton
        label={t('crm.forms.addSocialLink')}
        onPress={() => append({ name: '', url: '' } as never)}
        variant="outline"
        disabled={fields.length >= SOCIAL_LINK_MAX}
        testID="lead-social-add"
      />
    </YStack>
  );
}
