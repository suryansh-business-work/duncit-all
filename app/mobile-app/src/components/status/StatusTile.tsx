import type { ReactNode } from 'react';

import { AppImage } from '@/components/AppImage';
import { MEDIA_SCRIM } from '@duncit/utils';

import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** The ring around a 56px picture, 64px across either way: the accent while
 * unseen, a hairline once seen. Every tile in the rail wears it, so they line up. */
export function StoryRing({
  seen,
  testID,
  children,
}: Readonly<{ seen?: boolean; testID?: string; children: ReactNode }>) {
  const ringInner = (
    <YStack padding={2} borderRadius={999} backgroundColor="$background">
      {children}
    </YStack>
  );
  if (!seen) {
    return (
      <YStack padding={2} borderRadius={999} backgroundColor="$accent">
        {ringInner}
      </YStack>
    );
  }
  return (
    <YStack
      testID={testID ? `${testID}-seen-ring` : undefined}
      padding={1}
      borderRadius={999}
      borderWidth={1}
      borderColor="$borderColor"
    >
      {ringInner}
    </YStack>
  );
}

interface StatusTileProps {
  label: string;
  image?: string | null;
  /** Show the "+" add-story badge (own tile only). */
  badge?: boolean;
  /** Hairline ring when true (already seen), the accent ring when false (Bug 2). */
  seen?: boolean;
  /** Upload progress 0–100 — shows a % overlay while posting (Bug 1). */
  progress?: number;
  onPress?: () => void;
  /** Press handler for the "+" badge — used to add another story. */
  onBadgePress?: () => void;
  testID?: string;
}

/** A circular story avatar with a label. The ring is the solid accent for an
 * unseen story and a hairline once seen (Bug 2) — 2px deep either way, so a
 * tile never changes size; an optional "+" badge marks the upload tile and a %
 * overlay shows upload progress (Bug 1). mWeb twin: HomeStatusTile. */
export function StatusTile({
  label,
  image,
  badge,
  seen,
  progress,
  onPress,
  onBadgePress,
  testID,
}: Readonly<StatusTileProps>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const initial = (label[0] ?? '?').toUpperCase();
  const badgeTestID = testID ? `${testID}-badge` : undefined;
  const progressTestID = testID ? `${testID}-progress` : undefined;
  const uploading = typeof progress === 'number' && progress > 0 && progress < 100;

  const avatar = (
    <YStack
      width={56}
      height={56}
      borderRadius={999}
      backgroundColor="$primary"
      alignItems="center"
      justifyContent="center"
      overflow="hidden"
    >
      {image ? (
        <AppImage
          source={{ uri: image }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <Text fontSize={22} fontWeight="600" color="$onPrimary">
          {initial}
        </Text>
      )}
      {uploading ? (
        <YStack
          testID={progressTestID}
          position="absolute"
          top={0}
          bottom={0}
          left={0}
          right={0}
          alignItems="center"
          justifyContent="center"
          backgroundColor={MEDIA_SCRIM.text}
        >
          <Text fontSize={15} fontWeight="600" color="#ffffff">
            {Math.round(progress)}%
          </Text>
        </YStack>
      ) : null}
    </YStack>
  );

  // The + badge is a SIBLING of the tile button, laid over its ring: an
  // accessible parent hides a nested button from VoiceOver (4.1.2).
  return (
    <YStack width={72} position="relative">
      <YStack
        testID={testID}
        role="button"
        tabIndex={0}
        aria-label={label}
        onPress={onPress}
        width={72}
        alignItems="center"
        gap={8}
        pressStyle={PRESS_STYLE.control}
      >
        <StoryRing seen={seen} testID={testID}>
          {avatar}
        </StoryRing>
        <Text fontSize={12} lineHeight={16} color="$color" numberOfLines={1}>
          {label}
        </Text>
      </YStack>
      {badge ? (
        <YStack
          pressStyle={PRESS_STYLE.surface}
          testID={badgeTestID}
          role="button"
          tabIndex={0}
          hitSlop={11}
          aria-label={t('mweb.common.addStory')}
          onPress={onBadgePress}
          position="absolute"
          top={42}
          right={6}
          width={22}
          height={22}
          borderRadius={11}
          backgroundColor="$primary"
          alignItems="center"
          justifyContent="center"
          borderWidth={2}
          borderColor="$background"
        >
          <MaterialIcons name="add" size={13} color={onPrimary} />
        </YStack>
      ) : null}
    </YStack>
  );
}
