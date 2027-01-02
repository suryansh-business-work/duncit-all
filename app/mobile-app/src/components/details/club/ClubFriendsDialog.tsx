import { Modal, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Avatar, AvatarImage, ScrollView, Text, XStack, YStack } from 'tamagui';

import type { AttendeePerson } from '@/components/details/AttendeesDialog';
import { ModalThemeScope } from '@/components/ModalThemeScope';
import { useBottomInset } from '@/hooks/useBottomNavSpace';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  open: boolean;
  friends: AttendeePerson[];
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
}

/** The people in this club the viewer follows, as a bottom sheet. mWeb twin:
 * ClubFriendsDialog. */
export function ClubFriendsDialog({ open, friends, onClose, onOpenProfile }: Readonly<Props>) {
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  // The sheet is flush to the bottom edge the Android navigation bar paints over.
  const bottomInset = useBottomInset();

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <ModalThemeScope>
        <YStack flex={1} backgroundColor="rgba(0,0,0,0.5)" justifyContent="flex-end">
          <YStack
            testID="club-friends-dialog"
            backgroundColor="$surface"
            borderTopLeftRadius={28}
            borderTopRightRadius={28}
            padding={20}
            paddingBottom={20 + bottomInset}
            maxHeight="70%"
          >
            <XStack alignItems="center" justifyContent="space-between" marginBottom={16}>
              <Text fontSize={17} fontWeight="700" color="$color" role="heading">
                {t('mweb.clubDetails.friendsTitle')}
              </Text>
              <TouchableOpacity
                testID="friends-modal-close"
                role="button"
                aria-label={t('mweb.common.close')}
                hitSlop={11}
                onPress={onClose}
              >
                <MaterialIcons name="close" size={22} color={muted} />
              </TouchableOpacity>
            </XStack>
            <ScrollView>
              {friends.map((friend) => (
                <TouchableOpacity
                  key={friend.user_id}
                  testID={`club-friend-${friend.user_id}`}
                  role="button"
                  onPress={() => {
                    onClose();
                    onOpenProfile(friend.user_id);
                  }}
                >
                  <XStack alignItems="center" gap={12} paddingVertical={8}>
                    <Avatar circular size={40}>
                      <AvatarImage src={friend.profile_photo ?? undefined} />
                    </Avatar>
                    <Text fontSize={14} fontWeight="700" color="$color">
                      {friend.full_name}
                    </Text>
                  </XStack>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </YStack>
        </YStack>
      </ModalThemeScope>
    </Modal>
  );
}
