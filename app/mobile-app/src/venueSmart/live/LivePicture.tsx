import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';

interface Props {
  uri: string;
  /** The picture's own shape (width over height), once it is known. */
  onAspect: (aspect: number) => void;
}

/** The newest picture of a live camera, filling its frame. Never cached: it is gone with the next one. */
export function LivePicture({ uri, onAspect }: Readonly<Props>) {
  return (
    <Image
      testID="venue-smart-live-picture"
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      cachePolicy="none"
      transition={0}
      onLoad={({ source }) => {
        if (source.width > 0 && source.height > 0) onAspect(source.width / source.height);
      }}
    />
  );
}
