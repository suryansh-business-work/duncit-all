import type { ComponentType } from 'react';
import type { SupportFlagKey } from '@duncit/utils';

import { StackScreen } from '@/components/StackScreen';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import { SupportFeatureOff } from './SupportFeatureOff';

interface SupportFlagOff {
  /** The screen's own title, kept on the switched-off notice. */
  title: (t: Translate) => string;
  /** The screen's own testID, kept on the switched-off notice. */
  testID: string;
}

/**
 * Keeps a Support screen behind its `support_*` flag. Read on by default — the
 * server sends the flag's effective state (its own switch AND the Support
 * group's), so a list still loading never hides help. Switched off, a deep link
 * or a restored stack gets the screen's header over the "switched off" notice
 * instead of a form the server would refuse.
 */
export function withSupportFlag<P extends object>(
  Screen: ComponentType<P>,
  flag: SupportFlagKey,
  off: SupportFlagOff,
): ComponentType<P> {
  function SupportFlagScreen(props: P) {
    const enabled = useFeatureFlag(flag, true);
    const { t } = useTranslation();
    if (enabled) return <Screen {...props} />;
    return (
      <StackScreen title={off.title(t)} testID={off.testID}>
        <SupportFeatureOff />
      </StackScreen>
    );
  }
  SupportFlagScreen.displayName = `withSupportFlag(${Screen.displayName ?? Screen.name})`;
  return SupportFlagScreen;
}
