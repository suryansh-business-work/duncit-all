import { Children, isValidElement, type ComponentProps } from 'react';
import { YStack } from 'tamagui';

import { RiseItem } from './RiseItem';

/**
 * A column whose sections fade and rise one after another as they arrive. A
 * section that is not there takes no place, and one that appears later does not
 * remount its neighbours. mWeb twin: `RISE_CHILDREN_SX` on the page's Stack.
 */
export function RiseStack({ children, ...column }: Readonly<ComponentProps<typeof YStack>>) {
  return (
    <YStack {...column}>
      {Children.toArray(children)
        .filter(isValidElement)
        .map((section, index) => (
          <RiseItem key={section.key} index={index}>
            {section}
          </RiseItem>
        ))}
    </YStack>
  );
}
