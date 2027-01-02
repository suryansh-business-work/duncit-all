import type { ReactNode } from 'react';
import { View } from 'react-native';
import { YStack } from 'tamagui';

import type { FieldErrorRegistry } from '@/components/Field';
import { FloatingBar } from '@/components/FloatingBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';

interface Props {
  /** Above the steps, scrolling with them (the commission banner, a host-again notice). */
  header?: ReactNode;
  /** The step on screen. */
  children: ReactNode;
  /** The Back / Next / Create Pod row. */
  footer: ReactNode;
  /** The steps' field errors: given the scroll view and its content, so a
   * blocked Next can bring the first one into view. */
  errors?: FieldErrorRegistry;
}

/**
 * The Create a Pod page: the steps scroll, and the action row floats over the
 * foot of the screen, so Next is always one tap away — as on mWeb. The wizard
 * is a stack screen with no bottom nav, so the row replaces it rather than
 * stacking a second bar on top of one. The scroll keeps the bar's height free.
 */
export function StepperLayout({ header, children, footer, errors }: Readonly<Props>) {
  const bar = useMeasuredHeight();
  return (
    <YStack flex={1}>
      <RefreshScrollView
        ref={errors?.attach}
        flex={1}
        showsVerticalScrollIndicator={false}
        // A tap on a chip or a button lands while the keyboard is up, rather
        // than only closing the keyboard.
        keyboardShouldPersistTaps="handled"
      >
        {/* What scrolls, as one view the errors are measured against. Never
            flattened away, or Android would have nothing to measure. */}
        <View ref={errors?.attachContent} collapsable={false}>
          {header}
          {children}
          <YStack testID="create-pod-footer-room" height={bar.height} />
        </View>
      </RefreshScrollView>
      <FloatingBar testID="create-pod-footer" onLayout={bar.onLayout}>
        {footer}
      </FloatingBar>
    </YStack>
  );
}
