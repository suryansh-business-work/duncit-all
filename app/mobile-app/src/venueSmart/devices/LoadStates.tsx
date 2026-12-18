import type { ReactNode } from 'react';
import { Text } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import { LoadingIndicator } from '@/components/LoadingIndicator';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartGate } from '../shared/VenueSmartGate';

/** What LoadStates needs of a read (a VenueSmartLoad fits). */
export interface LoadStateLike {
  loading: boolean;
  failed: boolean;
  off: boolean;
  retry: () => void;
}

/**
 * The states around a Venue Smart read, in one place: the switched-off note,
 * a spinner, a plain "could not load" with Retry — and the content once it is
 * there.
 */
export function LoadStates({
  state,
  testID,
  children,
}: Readonly<{ state: LoadStateLike; testID: string; children: ReactNode }>) {
  const { t } = useTranslation();
  if (state.off) return <VenueSmartGate on={false}>{null}</VenueSmartGate>;
  if (state.loading) return <LoadingIndicator testID={`${testID}-loading`} />;
  if (state.failed) {
    return (
      <EmptyState
        testID={`${testID}-error`}
        icon="cloud-off"
        title={t('venueSmartCameras.common.loadFailed')}
        hint={t('venueSmartCameras.common.loadFailedHint')}
        actionLabel={t('venueSmartCameras.common.retry')}
        onAction={state.retry}
        actionTestID={`${testID}-retry`}
      />
    );
  }
  return <>{children}</>;
}

/** A change's failure, in one plain line under the control that made it. */
export function ActionError({
  message,
  testID,
}: Readonly<{ message?: string | null; testID: string }>) {
  if (!message) return null;
  return (
    <Text testID={testID} role="alert" fontSize={14} color="$danger">
      {message}
    </Text>
  );
}
