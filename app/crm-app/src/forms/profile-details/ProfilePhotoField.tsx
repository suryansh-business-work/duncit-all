import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { LeadAvatar } from '@/components/LeadAvatar';
import { AiMonitoringChip } from '@/features/ai-monitoring/AiMonitoringChip';
import { pickMedia, uploadPicked } from '@/features/email-templates/pickMedia';
import { PROFILE_PHOTO_SIZE } from '@/features/profile/profile.types';
import { useTranslation } from '@/hooks/useTranslation';
import { errorMessage } from '@/utils/errors';
import type { ProfileDetailsValues } from './profile-details.types';

/** The upload folder every surface files profile photos in. */
const FOLDER = '/users';

interface Props {
  control: Control<ProfileDetailsValues>;
  /** Whose initials stand in while there is no photo. */
  name: string;
}

/** The profile photo: what it is now, picked from this phone and uploaded, or removed. Kept on Save. */
export function ProfilePhotoField({ control, name }: Readonly<Props>) {
  const { t } = useTranslation();
  const { field } = useController({ control, name: 'profile_photo' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    setError(null);
    try {
      const [photo] = await pickMedia();
      if (!photo) return;
      setBusy(true);
      field.onChange(await uploadPicked(photo, FOLDER));
    } catch (err) {
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <YStack gap="$2">
      <Text fontWeight="600">{t('shell.profile.details.photo')}</Text>
      <XStack gap="$3" alignItems="center" flexWrap="wrap">
        <LeadAvatar
          name={name}
          photo={field.value}
          size={PROFILE_PHOTO_SIZE}
          testID="profile-photo-edit"
        />
        <DuncitButton
          label={field.value ? t('crmApp.profile.changePhoto') : t('crmApp.profile.addPhoto')}
          onPress={() => fireAndForget(pick(), logs.crmApp, 'crm-app/ProfilePhotoField', 'pick')}
          variant="outline"
          size="sm"
          loading={busy}
          testID="profile-photo-upload"
        />
        {field.value ? (
          <DuncitButton
            label={t('crmApp.profile.removePhoto')}
            onPress={() => field.onChange('')}
            variant="ghost"
            tone="danger"
            size="sm"
            disabled={busy}
            testID="profile-photo-remove"
          />
        ) : null}
      </XStack>
      <AiMonitoringChip />
      {error ? (
        <Text color="$danger" fontSize="$2" role="alert" testID="profile-photo-error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
