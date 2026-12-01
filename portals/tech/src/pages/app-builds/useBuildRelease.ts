import { useCallback } from 'react';
import { useReleaseDialog } from '../mobile-apps/release/useReleaseDialog';
import type { PushToAppStore, PushToPlay } from './queries';

const PLAY_TARGET = { INTERNAL: 'PLAY_INTERNAL', CLOSED: 'PLAY_CLOSED', PRODUCTION: 'PLAY_PRODUCTION' } as const;
const APPLE_TARGET = { TESTFLIGHT: 'TESTFLIGHT', APP_STORE: 'APP_REVIEW' } as const;

/** The table's push buttons. Every push is read first: the dialog shows what would be sent and what stops it. */
export function useBuildRelease(onReleased: () => void) {
  const { open, dialog } = useReleaseDialog(onReleased);
  const onPush = useCallback<PushToPlay>(
    (row, track) => open({ kind: 'build', buildId: row.id, target: PLAY_TARGET[track] }),
    [open]
  );
  const onPushAppStore = useCallback<PushToAppStore>(
    (row, track) => open({ kind: 'build', buildId: row.id, target: APPLE_TARGET[track] }),
    [open]
  );
  return { onPush, onPushAppStore, dialog };
}
