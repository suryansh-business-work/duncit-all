import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { rootTouchHandlers, setRecordingRoot } from '@/services/product-analytics';

const styles = StyleSheet.create({ root: { flex: 1 } });

/**
 * The app's root view for the clickstream: it observes every touch for the
 * heatmaps without becoming the responder (the control under the finger still
 * gets the press), and it is the view a screen recording captures. Layout is
 * a plain full-size box, exactly like the YStack it replaces.
 */
export function ClickstreamRoot({ children }: Readonly<{ children: ReactNode }>) {
  const ref = useRef<View>(null);
  useEffect(() => {
    setRecordingRoot(ref.current);
    return () => setRecordingRoot(null);
  }, []);
  return (
    <View
      ref={ref}
      collapsable={false}
      style={styles.root}
      testID="clickstream-root"
      onTouchStart={rootTouchHandlers.onTouchStart}
      onTouchEnd={rootTouchHandlers.onTouchEnd}
      onTouchCancel={rootTouchHandlers.onTouchCancel}
    >
      {children}
    </View>
  );
}
