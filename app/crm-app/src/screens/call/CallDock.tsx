import { useEffect, useMemo, type ReactNode } from 'react';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useCallStore } from '@/features/calls/callStore';
import { useAuthStore } from '@/stores/auth.store';
import { MinimizedCallBar } from './MinimizedCallBar';

/** Who the bar is about: a call placed, being placed or refused, while its own screen is not in front. */
const useMinimizedLead = () =>
  useCallStore((s) => {
    const asked = s.starting || s.logId !== null || s.error !== null;
    return asked && s.screen === null ? s.lead : null;
  });

/**
 * The app's screens with the minimised call under them (the portal's
 * CallSessionProvider). The bar takes its own room at the bottom, above the
 * system navigation bar, so it never covers a tab, a button or a message box.
 * A call still live on the server comes back when the app opens; signing out
 * forgets it.
 */
export function CallDock({ children }: Readonly<{ children: ReactNode }>) {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const insets = useSafeAreaInsets();
  const minimized = useMinimizedLead();
  const lead = signedIn ? minimized : null;
  // The bar sits above the system bar, so the screens over it keep no room for it.
  const screens = useMemo(() => (lead ? { ...insets, bottom: 0 } : insets), [lead, insets]);

  useEffect(() => {
    if (!signedIn) return undefined;
    const { restore, stop } = useCallStore.getState();
    fireAndForget(restore(), logs.crmApp, 'crm-app/CallDock', 'restore');
    return stop;
  }, [signedIn]);

  return (
    <YStack flex={1}>
      <SafeAreaInsetsContext.Provider value={screens}>
        <YStack flex={1}>{children}</YStack>
      </SafeAreaInsetsContext.Provider>
      {lead ? (
        <YStack backgroundColor="$surface" paddingBottom={insets.bottom} testID="call-dock">
          <ErrorBoundary route="MinimizedCallBar">
            <MinimizedCallBar lead={lead} />
          </ErrorBoundary>
        </YStack>
      ) : null}
    </YStack>
  );
}
