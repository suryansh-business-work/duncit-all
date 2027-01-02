import type { LayoutChangeEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

interface Props {
  following: boolean;
  busy: boolean;
  onToggleFollow: () => void;
  onOpenChat: () => void;
  /** The room the bar takes over the page. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/** Join the club — and, once joined, its chat — pinned under the page. mWeb
 * twin: ClubBottomBar. */
export function ClubBottomBar({
  following,
  busy,
  onToggleFollow,
  onOpenChat,
  onLayout,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink, onPrimary } = useThemeColors();

  return (
    <PinnedBottomBar testID="club-bottom-bar" onLayout={onLayout}>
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
    </PinnedBottomBar>
  );
}
