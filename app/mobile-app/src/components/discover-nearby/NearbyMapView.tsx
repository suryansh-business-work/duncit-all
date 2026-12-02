import { useMemo } from 'react';
import { WebView } from 'react-native-webview';

import { config } from '@/constants/config';

import { parseMapMessage, type MapMessage } from './nearby-map-html';

interface Props {
  /** The map page (buildNearbyMapHtml). A new page reloads the map. */
  html: string;
  label: string;
  onMessage: (message: MapMessage) => void;
}

/** The Discover map in a WebView: Google Maps JS has no native view in this app. Web twin: NearbyMapView.web. */
export function NearbyMapView({ html, label, onMessage }: Readonly<Props>) {
  // One source object per page, so a re-render of the screen never reloads the map. The page takes
  // mWeb's origin, so a Maps key restricted to Duncit's websites accepts it as it does mWeb's map.
  const source = useMemo(() => ({ html, baseUrl: config.webUrl }), [html]);
  return (
    <WebView
      testID="nearby-map"
      accessibilityLabel={label}
      originWhitelist={['*']}
      source={source}
      onMessage={(event) => {
        const message = parseMapMessage(event.nativeEvent.data);
        if (message) onMessage(message);
      }}
      onError={() => onMessage({ type: 'error' })}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  );
}
