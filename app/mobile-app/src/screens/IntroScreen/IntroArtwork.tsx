import { View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import type { AuthPicture } from '@/components/AuthBackground/types';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export type IntroSlide = 'find' | 'meet' | 'ticket';

const FALLBACK_ICONS = {
  find: 'explore',
  meet: 'groups',
  ticket: 'confirmation-number',
} as const;

/** Widths of the decorative bars under the ticket, left to right. */
const BARS = [4, 2, 6, 2, 3, 5, 2, 4, 6, 2, 3, 2, 5, 4, 2, 6, 3, 2];

interface Props {
  slide: IntroSlide;
  pictures: readonly AuthPicture[];
  width: number;
}

/** A picture, repeating the list when there are fewer than the artwork shows. */
const pick = (pictures: readonly AuthPicture[], index: number) => pictures[index % pictures.length];

function Picture({
  source,
  width,
  height,
}: Readonly<{ source?: AuthPicture; width: number; height: number }>) {
  return <AppImage source={source} style={{ width, height, borderRadius: radii.xs }} />;
}

/** Three wide cards, stepped left and right. */
function CardStack({
  pictures,
  width,
}: Readonly<{ pictures: readonly AuthPicture[]; width: number }>) {
  const cardWidth = Math.round(width * 0.66);
  return (
    <YStack width="100%" paddingHorizontal={spacing.screen} gap={16}>
      {[0, 1, 2].map((index) => (
        <YStack key={index} alignSelf={index === 1 ? 'flex-end' : 'flex-start'}>
          <Picture source={pick(pictures, index)} width={cardWidth} height={88} />
        </YStack>
      ))}
    </YStack>
  );
}

/** Three portraits held like a hand of cards. */
function Fan({ pictures, width }: Readonly<{ pictures: readonly AuthPicture[]; width: number }>) {
  const cardWidth = Math.round(width * 0.48);
  return (
    <XStack justifyContent="center" alignItems="center">
      {[-10, 0, 10].map((angle, index) => (
        <View
          key={angle}
          style={{
            marginHorizontal: -cardWidth / 3,
            zIndex: angle === 0 ? 1 : 0,
            transform: [{ rotate: `${angle}deg` }],
          }}
        >
          <Picture source={pick(pictures, index)} width={cardWidth} height={cardWidth * 1.45} />
        </View>
      ))}
    </XStack>
  );
}

function Chip({
  icon,
  label,
  fill,
  ink,
}: Readonly<{
  icon: 'chat' | 'mail-outline';
  label: string;
  fill: string;
  ink: 'onSuccess' | 'onPrimary';
}>) {
  const colors = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={8}
      paddingHorizontal={16}
      paddingVertical={8}
      borderRadius={radii.pill}
      backgroundColor={fill}
    >
      <MaterialIcons name={icon} size={16} color={colors[ink]} />
      <Text fontSize={13} fontWeight="700" color={`$${ink}`}>
        {label}
      </Text>
    </XStack>
  );
}

/** A ticket with the two places it can be sent. */
function Ticket({
  pictures,
  width,
}: Readonly<{ pictures: readonly AuthPicture[]; width: number }>) {
  const { t } = useTranslation();
  const cardWidth = Math.round(width * 0.66);
  return (
    <YStack width={cardWidth}>
      <YStack alignSelf="flex-start" marginLeft={-24} marginBottom={-16} zIndex={1}>
        <Chip icon="chat" label={t('mweb.podPending.whatsapp')} fill="$success" ink="onSuccess" />
      </YStack>
      <YStack borderRadius={radii.xs} backgroundColor="$surface" overflow="hidden">
        <Picture source={pick(pictures, 0)} width={cardWidth} height={132} />
        <YStack padding={16} borderTopWidth={1} borderStyle="dashed" borderColor="$borderColor">
          <XStack height={48} gap={4} justifyContent="center" overflow="hidden">
            {BARS.map((bar, index) => (
              <YStack key={`${bar}-${String(index)}`} width={bar} backgroundColor="$color" />
            ))}
          </XStack>
        </YStack>
      </YStack>
      <YStack alignSelf="flex-end" marginRight={-24} marginTop={-16}>
        <Chip
          icon="mail-outline"
          label={t('mweb.podPending.email')}
          fill="$primary"
          ink="onPrimary"
        />
      </YStack>
    </YStack>
  );
}

const ARTWORK = { find: CardStack, meet: Fan, ticket: Ticket };

/**
 * One slide's picture art, built from Admin's intro pictures — decoration only,
 * the card below says what the slide is about. With no pictures, one large icon.
 */
export function IntroArtwork({ slide, pictures, width }: Readonly<Props>) {
  const { color } = useThemeColors();
  const Art = ARTWORK[slide];
  return (
    <YStack
      testID={`intro-artwork-${slide}`}
      width={width}
      flex={1}
      alignItems="center"
      justifyContent="center"
      overflow="hidden"
    >
      {pictures.length > 0 ? (
        <Art pictures={pictures} width={width} />
      ) : (
        <YStack
          width={160}
          height={160}
          borderRadius={radii.pill}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
        >
          <MaterialIcons name={FALLBACK_ICONS[slide]} size={72} color={color} />
        </YStack>
      )}
    </YStack>
  );
}
