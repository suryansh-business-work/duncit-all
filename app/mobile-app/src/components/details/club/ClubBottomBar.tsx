import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { AIRY_SPACE } from '@/components/ui-standard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

const SHADOW_OFFSET = { width: 0, height: -4 };

interface Props {
  following: boolean;
  busy: boolean;
  onToggleFollow: () => void;
  onOpenChat: () => void;
}

/** Join the club — and, once joined, its chat — pinned under the page. mWeb
 * twin: ClubBottomBar. */
export function ClubBottomBar({ following, busy, onToggleFollow, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink, onPrimary } = useThemeColors();

  return (
    <YStack
      testID="club-bottom-bar"
      backgroundColor="$surface"
      shadowColor="#000000"
      shadowOpacity={0.06}
      shadowRadius={16}
      shadowOffset={SHADOW_OFFSET}
    >
      <SafeAreaView edges={['bottom']}>
        <XStack gap={12} paddingVertical={12} paddingHorizontal={AIRY_SPACE.gutter}>
          {following ? (
            <DuncitButton
              testID="club-hero-chat"
              label={t('mweb.clubDetails.clubChat')}
              variant="soft"
              tone="neutral"
              icon={<MaterialIcons name="chat-bubble-outline" size={18} color={ink} />}
              onPress={onOpenChat}
            />
          ) : null}
          <YStack flex={1}>
            <TourAnchor tour="club" anchor="club-follow">
              <DuncitButton
                testID="club-follow"
                label={following ? t('mweb.home.joinedClub') : t('mweb.home.joinClub')}
                variant={following ? 'soft' : 'solid'}
                tone={following ? 'neutral' : 'primary'}
                loading={busy}
                fullWidth
                icon={
                  <MaterialIcons
                    name={following ? 'check' : 'person-add-alt'}
                    size={18}
                    color={following ? ink : onPrimary}
                  />
                }
                onPress={onToggleFollow}
              />
            </TourAnchor>
          </YStack>
        </XStack>
      </SafeAreaView>
    </YStack>
  );
}
