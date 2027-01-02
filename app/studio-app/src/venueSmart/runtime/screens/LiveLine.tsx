import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import type { LiveLink } from '../../live/livePublisher';

interface LinkCopy {
  key: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
  tone: 'success' | 'muted' | 'warning';
}

const KEY = 'venueSmartCameras.runtime.link';

const LINK_COPY: Readonly<Record<LiveLink, LinkCopy>> = {
  lan: { key: `${KEY}.lan`, icon: 'wifi', tone: 'success' },
  server: { key: `${KEY}.server`, icon: 'public', tone: 'success' },
  off: { key: `${KEY}.off`, icon: 'visibility-off', tone: 'muted' },
  none: { key: `${KEY}.none`, icon: 'cloud-off', tone: 'warning' },
};

/** Under the picture: how this camera can be watched from another phone, and that somebody is watching it now. */
export function LiveLine({ link, watching }: Readonly<{ link: LiveLink; watching: boolean }>) {
  const { t } = useStudioCopy();
  const colors = useThemeColors();
  const copy: LinkCopy = watching
    ? { key: 'venueSmartCameras.live.watching', icon: 'visibility', tone: 'success' }
    : LINK_COPY[link];
  return (
    <XStack gap={8} alignItems="center" role="status" aria-live="polite">
      <MaterialIcons name={copy.icon} size={18} color={colors[copy.tone]} />
      <Text
        testID="venue-smart-runtime-link"
        flex={1}
        fontSize={14}
        fontWeight="700"
        color={`$${copy.tone}`}
      >
        {t(copy.key)}
      </Text>
    </XStack>
  );
}
