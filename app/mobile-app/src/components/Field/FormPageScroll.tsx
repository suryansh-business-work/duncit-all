import { useState, type ReactNode } from 'react';
import { spacing } from '@duncit/auth-tokens';
import { View } from 'react-native';

import { RefreshScrollView } from '@/components/PullToRefresh';
import {
  createFieldErrorRegistry,
  FieldErrorContext,
  type FieldErrorRegistry,
} from './fieldErrors';

interface Props {
  children: ReactNode;
  /** Pass one when the screen itself has to scroll to an error. */
  registry?: FieldErrorRegistry;
}

/**
 * A form page's scroll view that knows where its field errors are, so a refused
 * submit can scroll to the first one instead of leaving the buyer at the button.
 */
export function FormPageScroll({ children, registry }: Readonly<Props>) {
  const [own] = useState(createFieldErrorRegistry);
  const errors = registry ?? own;
  return (
    <FieldErrorContext.Provider value={errors}>
      <RefreshScrollView
        ref={errors.attach}
        contentContainerStyle={{
          padding: 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: 32,
        }}
      >
        {/* What scrolls, as one view the errors are measured against. Never
            flattened away, or Android would have nothing to measure. */}
        <View ref={errors.attachContent} collapsable={false} style={{ gap: 16 }}>
          {children}
        </View>
      </RefreshScrollView>
    </FieldErrorContext.Provider>
  );
}
