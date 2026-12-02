import { useEffect, useRef } from 'react';

import { parseMapMessage, type MapMessage } from './nearby-map-html';

interface Props {
  html: string;
  label: string;
  onMessage: (message: MapMessage) => void;
}

/**
 * Web variant — the same map page in a DOM <iframe srcdoc> (react-native-web
 * has no WebView). The page posts to its parent; only messages from this
 * frame are read.
 */
export function NearbyMapView({ html, label, onMessage }: Readonly<Props>) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const message = parseMapMessage(event.data);
      if (message) onMessage(message);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage]);

  return (
    <iframe
      ref={frame}
      title={label}
      srcDoc={html}
      data-testid="nearby-map"
      style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
    />
  );
}
