import { useState } from 'react';
import { Image } from 'react-native';

import { RADII } from '@/constants/design';

/** The shape a picture takes until its real one is known. */
const STARTING_RATIO = 16 / 9;

/** A picture in rich text: as wide as the text, as tall as its own shape makes it. */
export function RichTextImage({ src, alt }: Readonly<{ src: string; alt: string }>) {
  const [ratio, setRatio] = useState(STARTING_RATIO);
  return (
    <Image
      source={{ uri: src }}
      accessible={Boolean(alt)}
      accessibilityRole="image"
      accessibilityLabel={alt || undefined}
      resizeMode="contain"
      style={{ width: '100%', aspectRatio: ratio, borderRadius: RADII.sm }}
      onLoad={({ nativeEvent: { source } }) => {
        if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
      }}
      testID="rich-text-image"
    />
  );
}
