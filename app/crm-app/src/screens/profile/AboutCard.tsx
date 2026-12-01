import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import type { MyProfile } from '@/features/profile/profile.types';
import {
  ProfileDetailsForm,
  profileDetailsDefaults,
  type ProfileDetailsValues,
} from '@/forms/profile-details';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '@/screens/lead/tabs/parts/LinkText';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { haptics } from '@/services/haptics';

interface Props {
  profile: MyProfile;
  /** The person's name, for the initials while there is no photo. */
  name: string;
  onSave: (values: ProfileDetailsValues) => Promise<void>;
}

/** The saved bio and links, read-only. */
function AboutView({ profile }: Readonly<{ profile: MyProfile }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$2">
      <Text color={profile.bio ? '$color' : '$muted'} testID="profile-bio">
        {profile.bio || t('shell.profile.details.noBio')}
      </Text>
      {profile.profile_links.length > 0 ? (
        profile.profile_links.map((link) => (
          <LinkText key={`${link.label}-${link.url}`} href={link.url} label={link.label} />
        ))
      ) : (
        <Text color="$muted">{t('shell.profile.details.noLinks')}</Text>
      )}
    </YStack>
  );
}

/** Photo, name, bio and links: read, then Edit, then read again. */
export function AboutCard({ profile, name, onSave }: Readonly<Props>) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async (values: ProfileDetailsValues) => {
    await onSave(values);
    haptics.success();
    setEditing(false);
    setSaved(true);
  };

  return (
    <Card title={t('shell.profile.details.aboutTitle')} testID="profile-about">
      <Text color="$muted" fontSize="$2">
        {t('shell.profile.details.aboutHint')}
      </Text>
      {saved ? (
        <TabAlert tone="success" onClose={() => setSaved(false)} testID="profile-saved">
          {t('shell.profile.updated')}
        </TabAlert>
      ) : null}
      {editing ? (
        <ProfileDetailsForm
          initial={profileDetailsDefaults(profile, profile)}
          name={name}
          onSubmit={save}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <AboutView profile={profile} />
          <XStack>
            <DuncitButton
              label={t('shell.common.edit')}
              onPress={() => {
                setSaved(false);
                setEditing(true);
              }}
              variant="outline"
              size="sm"
              testID="account-edit"
            />
          </XStack>
        </>
      )}
    </Card>
  );
}
