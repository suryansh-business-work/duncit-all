import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { PROFILE_BIO_MAX_LENGTH } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { TextField } from '@/components/TextField';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import { formResolver } from '@/utils/form-resolver';
import { ProfileLinksFields } from './ProfileLinksFields';
import { ProfilePhotoField } from './ProfilePhotoField';
import { makeProfileDetailsSchema, type ProfileDetailsValues } from './profile-details.types';

interface Props {
  initial: ProfileDetailsValues;
  /** The account's name, for the initials while there is no photo. */
  name: string;
  /** Saves; a thrown error's message is shown under the form. */
  onSubmit: (values: ProfileDetailsValues) => Promise<void>;
  onCancel: () => void;
}

/** Photo, name, bio and links: the editable half of the profile, as the portal edits it. */
export function ProfileDetailsForm({ initial, name, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const resolver = useMemo(
    () => formResolver<ProfileDetailsValues>(makeProfileDetailsSchema(t)),
    [t],
  );
  const { control, handleSubmit, formState } = useForm<
    ProfileDetailsValues,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any,
    ProfileDetailsValues
  >({ defaultValues: initial, resolver, mode: 'onTouched' });

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(errorMessage(err, t('shell.profile.genericError')));
    }
  });

  return (
    <YStack gap="$3" testID="profile-details-form">
      <ProfilePhotoField control={control} name={name} />
      <TextField
        control={control}
        name="first_name"
        label={t('shell.profile.firstName')}
        required
        testID="field-first_name"
      />
      <TextField
        control={control}
        name="last_name"
        label={t('shell.profile.lastName')}
        testID="field-last_name"
      />
      <TextField
        control={control}
        name="bio"
        label={t('shell.profile.details.bio')}
        hint={t('mweb.accountEdit.bioHint', { vars: { max: PROFILE_BIO_MAX_LENGTH } })}
        maxLength={PROFILE_BIO_MAX_LENGTH}
        multiline
        testID="field-bio"
      />
      <ProfileLinksFields control={control} />
      {error ? (
        <Text color="$danger" role="alert" testID="account-edit-error">
          {error}
        </Text>
      ) : null}
      <XStack gap="$2" justifyContent="flex-end">
        <DuncitButton
          label={t('shell.common.cancel')}
          onPress={onCancel}
          variant="ghost"
          disabled={formState.isSubmitting}
          testID="account-edit-cancel"
        />
        <DuncitButton
          label={t('shell.common.save')}
          onPress={submit}
          loading={formState.isSubmitting}
          testID="account-edit-submit"
        />
      </XStack>
    </YStack>
  );
}
