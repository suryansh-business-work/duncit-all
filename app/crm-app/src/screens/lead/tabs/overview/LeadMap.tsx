import { Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { config } from '@/constants/config';
import { RADII } from '@/constants/design';
import { useTranslation } from '@/hooks/useTranslation';
import { LinkText } from '../parts/LinkText';

/** The portal's map frame height. */
const MAP_HEIGHT = 220;

/** The no-key Google Maps frame the portal embeds; Google only answers it inside a frame. */
const embedUrl = (address: string): string =>
  `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;

const frameHtml = (address: string): string =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>` +
  `<body style="margin:0"><iframe src="${embedUrl(address)}" style="border:0;width:100%;height:100vh"></iframe></body></html>`;

/** The page the frame sits in, which is all this view may show; anything else opens outside the app. */
export function stayOnMap(request: { url: string; isTopFrame?: boolean }): boolean {
  if (request.isTopFrame === false) return true;
  if (request.url === 'about:blank' || request.url.startsWith(config.portalUrl)) return true;
  fireAndForget(Linking.openURL(request.url), logs.crmApp, 'crm-app/LeadMap', 'openURL');
  return false;
}

interface Props {
  /** The address the map is drawn for; '' when the venue has none. */
  address: string;
  /** Google Maps for it, or the venue's own map link. */
  url: string | null;
}

/** The venue's map (the portal's MapEmbed) with its Google Maps link, or a nudge to add an address. */
export function LeadMap({ address, url }: Readonly<Props>) {
  const { t } = useTranslation();
  if (!url) {
    return (
      <Text color="$muted" testID="lead-map-empty">
        {t('crm.leadDetail.mapEmpty')}
      </Text>
    );
  }
  const label = t('crm.leadDetail.mapOf', { vars: { address } });
  return (
    <YStack gap="$2" paddingTop="$2">
      <YStack
        height={MAP_HEIGHT}
        borderRadius={RADII.sm}
        borderWidth={1}
        borderColor="$borderColor"
        overflow="hidden"
      >
        <WebView
          source={{ html: frameHtml(address), baseUrl: config.portalUrl }}
          onShouldStartLoadWithRequest={stayOnMap}
          setSupportMultipleWindows={false}
          nestedScrollEnabled
          accessibilityLabel={label}
          testID="lead-map"
        />
      </YStack>
      <LinkText href={url} label={t('crm.leadDetail.openInMaps')} testID="lead-map-link" />
    </YStack>
  );
}
