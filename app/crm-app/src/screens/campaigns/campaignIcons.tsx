import { MaterialIcons } from '@expo/vector-icons';
import { YStack, useTheme } from 'tamagui';
import type { CampaignChannel, CrmTone } from '@duncit/utils';

import type { IconName } from '@/components/mobile/EmptyState';
import { Glyph, type AnyIcon } from '@/components/mobile/Glyph';
import { RADII } from '@/constants/design';

const CHANNEL_ICONS: Readonly<Record<CampaignChannel, AnyIcon>> = {
  EMAIL: { name: 'mail-outline' },
  WHATSAPP: { set: 'community', name: 'whatsapp' },
  NOTIFICATION: { name: 'notifications-none' },
  POPUP: { name: 'web-asset' },
  // The ring a status is drawn with.
  STATUS: { name: 'donut-large' },
  INSTAGRAM: { set: 'community', name: 'instagram' },
  FACEBOOK: { set: 'community', name: 'facebook' },
  // The @ is how Threads names a profile.
  THREADS: { set: 'community', name: 'at' },
  YOUTUBE: { set: 'community', name: 'youtube' },
  LINKEDIN: { set: 'community', name: 'linkedin' },
  X: { set: 'community', name: 'alpha-x' },
};

/** A channel's mark on a soft square; a loudhailer for one this build does not know. Decorative: the channel is named beside it. */
export function ChannelMark({ channel }: Readonly<{ channel: CampaignChannel }>) {
  return (
    <YStack
      width={40}
      height={40}
      borderRadius={RADII.md}
      backgroundColor="$primarySoft"
      alignItems="center"
      justifyContent="center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`campaign-channel-${channel}`}
    >
      <Glyph icon={CHANNEL_ICONS[channel] ?? { name: 'campaign' }} ink="onPrimarySoft" />
    </YStack>
  );
}

const STEP_ICONS: Readonly<Record<string, IconName>> = {
  SENT: 'send',
  DELIVERED: 'done-all',
  OPENED: 'drafts',
  VIEWED: 'visibility',
  CLICKED: 'ads-click',
  DISMISSED: 'highlight-off',
  REPLIED: 'reply',
  UNSUBSCRIBED: 'unsubscribe',
};

/** The theme's ink for each tone, as the portal colours it. */
const INK = {
  success: 'success',
  error: 'danger',
  warning: 'warning',
  info: 'info',
  default: 'muted',
} as const satisfies Record<CrmTone, string>;

/** A step of the story in its tone's ink; a clock for one this build does not know. */
export function StepIcon({ kind, tone }: Readonly<{ kind: string; tone: CrmTone }>) {
  const theme = useTheme();
  return (
    <MaterialIcons
      name={STEP_ICONS[kind] ?? 'schedule'}
      size={20}
      color={theme[INK[tone]]?.val}
      accessibilityElementsHidden
    />
  );
}
