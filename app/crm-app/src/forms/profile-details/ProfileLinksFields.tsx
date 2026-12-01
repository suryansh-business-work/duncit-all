import { useFieldArray, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { PROFILE_LINKS_MAX } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { IconAction } from '@/components/settings-editors/IconAction';
import { SURFACE } from '@/components/surface';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import type { ProfileDetailsValues } from './profile-details.types';

/** Websites and social accounts: up to the server's five, each a label and a URL. */
export function ProfileLinksFields({
  control,
}: Readonly<{ control: Control<ProfileDetailsValues> }>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'profile_links' });

  return (
    <YStack gap="$2">
      <Text fontWeight="700" role="heading">
        {t('shell.profile.details.linksTitle')}
      </Text>
      <Text color="$muted" fontSize="$2">
        {t('shell.profile.details.linksHint', { vars: { max: PROFILE_LINKS_MAX } })}
      </Text>
      {fields.map((field, index) => (
        <YStack key={field.id} {...SURFACE} gap="$2" testID={`profile-link-${index}`}>
          <TextField
            control={control}
            name={`profile_links.${index}.label`}
            label={t('shell.profile.details.linkLabel')}
            placeholder={t('shell.profile.details.linkLabelPlaceholder')}
            testID={`profile-link-label-${index}`}
          />
          <TextField
            control={control}
            name={`profile_links.${index}.url`}
            label={t('shell.profile.details.linkUrl')}
            placeholder={t('shell.profile.details.linkUrlPlaceholder')}
            keyboardType="url"
            testID={`profile-link-url-${index}`}
          />
          <XStack justifyContent="flex-end">
            <IconAction
              icon="delete"
              label={t('shell.profile.details.removeLink', { vars: { n: index + 1 } })}
              onPress={() => remove(index)}
              danger
              testID={`profile-link-remove-${index}`}
            />
          </XStack>
        </YStack>
      ))}
      {fields.length < PROFILE_LINKS_MAX ? (
        <XStack>
          <DuncitButton
            label={t('shell.profile.details.addLink')}
            onPress={() => append({ label: '', url: '' })}
            variant="outline"
            size="sm"
            testID="profile-link-add"
          />
        </XStack>
      ) : null}
    </YStack>
  );
}
