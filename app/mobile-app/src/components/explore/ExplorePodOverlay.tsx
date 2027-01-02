import { useState } from 'react';
import { spacing } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { ExplorePod } from '@/stores/explore.store';
import { podDateLabel, podPriceLabel } from '@/utils/pod-format';
import { MediaScrim } from '@/components/MediaScrim';
import { PRESS_STYLE } from '@duncit/buttons-native';

const CAPTION_COLLAPSE_AT = 90;

function Chip({ icon, label }: Readonly<{ icon?: string; label: string }>) {
  const { onPrimary } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={4}
      height={28}
      borderRadius={999}
      paddingHorizontal={12}
      backgroundColor={MEDIA_SCRIM.chip}
    >
      {icon ? <MaterialIcons name={icon as never} size={14} color={onPrimary} /> : null}
      <Text color="$onPrimary" fontSize={12} fontWeight="600">
        {label}
      </Text>
    </XStack>
  );
}

/** The tappable club row (disc + name + verified badge) at the top of the overlay. */
function ClubLink({
  clubName,
  isVerified,
  onOpenClub,
}: Readonly<{ clubName: string; isVerified?: boolean; onOpenClub?: () => void }>) {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  // The blue tick is part of the name, not a picture only (1.1.1).
  const linkLabel = isVerified ? `${clubName}, ${t('mweb.explore.verifiedClub')}` : clubName;
  return (
    <PressScale testID="explore-club-link" accessibilityLabel={linkLabel} onPress={onOpenClub}>
      <XStack alignItems="center" gap={8}>
        <YStack
          width={26}
          height={26}
          borderRadius={13}
          backgroundColor={MEDIA_SCRIM.chip}
          alignItems="center"
          justifyContent="center"
        >
          <MaterialIcons name="groups" size={15} color={onPrimary} />
        </YStack>
        <Text color="$onPrimary" fontSize={14} fontWeight="600" numberOfLines={1}>
          {clubName}
        </Text>
        {isVerified ? (
          <MaterialIcons
            testID="explore-club-verified"
            name="verified"
            size={16}
            color={onPrimary}
          />
        ) : null}
      </XStack>
    </PressScale>
  );
}

/** The pod description, clamped to 2 lines with a More / Show less toggle when long. */
function Caption({
  description,
  collapsible,
  expanded,
  onToggle,
}: Readonly<{
  description: string;
  collapsible: boolean;
  expanded: boolean;
  onToggle: () => void;
}>) {
  const { t } = useTranslation();
  const lines = collapsible && !expanded ? 2 : undefined;
  const toggleLabel = expanded ? t('mweb.explore.showLess') : t('mweb.explore.more');
  // A long caption is a disclosure: one button that says whether it is open.
  const toggleA11y = collapsible
    ? ({ role: 'button', tabIndex: 0, 'aria-expanded': expanded } as const)
    : {};

  return (
    <YStack
      pressStyle={PRESS_STYLE.surface}
      testID="explore-caption-wrap"
      {...toggleA11y}
      onPress={collapsible ? onToggle : undefined}
    >
      <Text testID="explore-caption" color="$onPrimary" fontSize={14} numberOfLines={lines}>
        {description}
      </Text>
      {collapsible ? (
        <Text testID="explore-caption-toggle" color="$onPrimary" fontSize={12} fontWeight="600">
          {toggleLabel}
        </Text>
      ) : null}
    </YStack>
  );
}

interface ExplorePodOverlayProps {
  pod: ExplorePod;
  clubName?: string;
  isVerified?: boolean;
  onOpenClub?: () => void;
  bottom?: number;
}

/** The pod info on its own scrim (club, title, description, chips) anchored
 * above the join bar of a reel. RN port of mWeb's ExplorePodOverlay. */
export function ExplorePodOverlay({
  pod,
  clubName,
  isVerified,
  onOpenClub,
  bottom = 150,
}: Readonly<ExplorePodOverlayProps>) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const description = pod.pod_description ?? '';
  const collapsible = description.length > CAPTION_COLLAPSE_AT;
  const toggleCaption = () => setExpanded((v) => !v);

  // Down to the reel's foot, so the scrim also grounds the join bar.
  return (
    <YStack
      position="absolute"
      left={0}
      right={0}
      bottom={0}
      zIndex={1}
      paddingLeft={spacing.screen}
      paddingRight={80}
      paddingBottom={bottom}
      gap={8}
      pointerEvents="box-none"
    >
      <MediaScrim />
      {clubName ? (
        <ClubLink clubName={clubName} isVerified={isVerified} onOpenClub={onOpenClub} />
      ) : null}
      <Text color="$onPrimary" fontSize={22} fontWeight="600" lineHeight={26} numberOfLines={2}>
        {pod.pod_title}
      </Text>
      {description ? (
        <Caption
          description={description}
          collapsible={collapsible}
          expanded={expanded}
          onToggle={toggleCaption}
        />
      ) : null}
      <XStack gap={8} flexWrap="wrap">
        <Chip label={podPriceLabel(pod, t)} />
        {pod.pod_date_time ? <Chip icon="event" label={podDateLabel(pod)} /> : null}
      </XStack>
    </YStack>
  );
}
