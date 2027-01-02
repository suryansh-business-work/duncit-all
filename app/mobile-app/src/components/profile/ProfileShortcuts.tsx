import { useState, type ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { DuncitDialog } from '@/components/DuncitDialog/DuncitDialog';
import { ProfileLinksList } from '@/components/profile/ProfileLinksList';
import { ProfilePetInfo } from '@/components/profile/ProfilePetInfo';
import type { ProfileMe } from '@/hooks/useProfile';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

function Shortcut({
  testID,
  icon,
  label,
  onPress,
}: Readonly<{
  testID: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
}>) {
  const { accent } = useThemeColors();
  return (
    <YStack
      testID={testID}
      role="button"
      aria-label={label}
      tabIndex={0}
      onPress={onPress}
      width={76}
      alignItems="center"
      gap={8}
      pressStyle={PRESS_STYLE.control}
    >
      <XStack
        width={52}
        height={52}
        borderRadius={26}
        alignItems="center"
        justifyContent="center"
        backgroundColor="$soft"
      >
        <MaterialIcons name={icon} size={22} color={accent} />
      </XStack>
      <Text fontSize={12} color="$color" numberOfLines={1}>
        {label}
      </Text>
    </YStack>
  );
}

/** The round shortcuts under the badges: Hosting and Venue open their screens;
 * Links and the pet open in a sheet. mWeb twin: profile-page/ProfileShortcuts. */
export function ProfileShortcuts({
  me,
  onOpenHost,
  onOpenVenue,
}: Readonly<{ me: ProfileMe; onOpenHost: () => void; onOpenVenue: () => void }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'links' | 'pet' | null>(null);
  const pet = me.pet_profile;
  const close = () => setOpen(null);

  return (
    <XStack justifyContent="space-between" paddingHorizontal={spacing.screen} paddingTop={32}>
      <Shortcut
        testID="profile-host"
        icon="work"
        label={t('mweb.profile.shortcutHosting')}
        onPress={onOpenHost}
      />
      <Shortcut
        testID="profile-venue"
        icon="store"
        label={t('mweb.profile.shortcutVenue')}
        onPress={onOpenVenue}
      />
      {me.profile_links.length > 0 ? (
        <Shortcut
          testID="profile-links"
          icon="link"
          label={t('mweb.profile.links')}
          onPress={() => setOpen('links')}
        />
      ) : null}
      {pet ? (
        <Shortcut
          testID="profile-pet"
          icon="pets"
          label={pet.name || t('mweb.profile.shortcutPet')}
          onPress={() => setOpen('pet')}
        />
      ) : null}

      <DuncitDialog
        open={open === 'links'}
        onClose={close}
        testID="profile-links-sheet"
        title={t('mweb.profile.links')}
        closeLabel={t('mweb.common.close')}
      >
        <ProfileLinksList links={me.profile_links} />
      </DuncitDialog>
      {pet ? (
        <DuncitDialog
          open={open === 'pet'}
          onClose={close}
          testID="profile-pet-sheet"
          title={t('mweb.profile.petProfile')}
          closeLabel={t('mweb.common.close')}
        >
          <ProfilePetInfo pet={pet} />
        </DuncitDialog>
      ) : null}
    </XStack>
  );
}
