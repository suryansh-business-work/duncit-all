import type { ReactNode } from 'react';
import { Spinner, YStack } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import { fireAndForget } from '@/utils/fire-and-forget';
import { useTranslation } from '@/hooks/useTranslation';

import { VenueSmartGate } from '../shared/VenueSmartGate';
import type { PosLoad } from './usePosLoad';

/** A spinner a screen reader announces. */
export function PosSpinner({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <YStack
      testID={testID}
      role="progressbar"
      aria-label={t('venueSmartPos.common.loading')}
      paddingVertical={40}
      alignItems="center"
    >
      <Spinner size="large" color="$primary" />
    </YStack>
  );
}

interface Props<T> {
  load: Pick<PosLoad<T>, 'data' | 'problem' | 'reload'>;
  testID: string;
  children: (data: T) => ReactNode;
}

/** The states around one POS read: switched off, failed with Retry, loading, then the content. */
export function PosStates<T>({ load, testID, children }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  if (load.problem === 'off') return <VenueSmartGate on={false}>{null}</VenueSmartGate>;
  if (load.problem === 'failed') {
    return (
      <EmptyState
        testID={`${testID}-failed`}
        icon="cloud-off"
        title={t('venueSmartPos.common.loadFailed')}
        hint={t('venueSmartPos.common.loadFailedHint')}
        actionLabel={t('venueSmartPos.common.retry')}
        onAction={() => fireAndForget(load.reload())}
        actionTestID={`${testID}-retry`}
      />
    );
  }
  if (load.data === null) return <PosSpinner testID={`${testID}-loading`} />;
  return <>{children(load.data)}</>;
}
