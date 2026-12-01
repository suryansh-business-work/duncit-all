import { useRef } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from 'tamagui';

import { MOBILE } from '@/constants/design';

interface Props {
  disabled: boolean;
  onStart: () => void;
  onMove: (dy: number) => void;
  onDrop: (dy: number) => void;
  onCancel: () => void;
  testID: string;
}

/**
 * The grip a row is dragged by, as the portal's. Screen readers skip it: move
 * up / move down beside it do the same without dragging (WCAG 2.5.7).
 */
export function DragHandle({
  disabled,
  onStart,
  onMove,
  onDrop,
  onCancel,
  testID,
}: Readonly<Props>) {
  const theme = useTheme();
  const startY = useRef(0);
  const travelled = (event: GestureResponderEvent) => event.nativeEvent.pageY - startY.current;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onStartShouldSetResponder={() => !disabled}
      // The list keeps still under the finger while a row is dragged.
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        startY.current = event.nativeEvent.pageY;
        onStart();
      }}
      onResponderMove={(event) => onMove(travelled(event))}
      onResponderRelease={(event) => onDrop(travelled(event))}
      onResponderTerminate={onCancel}
      style={{
        width: MOBILE.touch,
        height: MOBILE.touch,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
      testID={testID}
    >
      <MaterialIcons name="drag-indicator" size={MOBILE.icon} color={theme.muted?.val} />
    </View>
  );
}
