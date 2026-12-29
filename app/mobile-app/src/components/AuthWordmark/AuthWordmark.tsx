import { useState } from 'react';
import { Image } from 'react-native';

import { useBranding } from '@/hooks/useBranding';

/** What the mark is called until Branding answers. */
const DEFAULT_NAME = 'Duncit';
/** The official wordmark, drawn until Branding has one and when it cannot load. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const BUNDLED = require('../../../assets/duncit-wordmark.png') as number;
/** The artwork's box: the bundled file and Branding's are both 1936 x 849. */
const ART_RATIO = 1936 / 849;
/** The box's width for each point of `size` (136 wide at the 40 heading). */
const WIDTH_PER_SIZE = 3.4;
/** The artwork carries this share of clear space above and below its letters. */
const CLEAR_SPACE = 0.13;

/**
 * The wordmark of the sign-in screens, with no tile behind it. The picture is
 * Branding's, so a new one needs no release. mWeb twin: components/AuthWordmark.
 */
export function AuthWordmark({ size }: Readonly<{ size: number }>) {
  const { data } = useBranding();
  const [failed, setFailed] = useState('');
  // The shape of the picture drawn, so one of another shape still starts where
  // the heading does instead of floating mid-box.
  const [ratio, setRatio] = useState(ART_RATIO);
  const url = data?.branding?.website_header_logo_url ?? '';
  const remote = url === failed ? '' : url;
  const box = Math.round(size * WIDTH_PER_SIZE);
  const height = Math.round(box / ART_RATIO);
  const width = Math.min(box, Math.round(height * ratio));
  return (
    <Image
      testID="auth-wordmark"
      source={remote ? { uri: remote } : BUNDLED}
      onError={() => setFailed(remote)}
      onLoad={({ nativeEvent }) => {
        // In a browser this is the DOM's own event, with no `source`: the artwork's shape stays.
        const { source } = nativeEvent as Partial<typeof nativeEvent>;
        if (source) setRatio(source.width / source.height);
      }}
      resizeMode="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel={data?.branding?.app_name || DEFAULT_NAME}
      // The brand's own colours stay as they are when the phone inverts colours.
      accessibilityIgnoresInvertColors
      style={{ width, height, marginVertical: -Math.round(height * CLEAR_SPACE) }}
    />
  );
}
