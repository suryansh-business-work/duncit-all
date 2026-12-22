import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/shell';
import { notify, notifyError } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { PUSH_APP_BUILD_TO_APP_STORE, PUSH_APP_BUILD_TO_PLAY_STORE } from '../../app-builds/queries';
import { SUBMIT_LATEST_BUILD_TO_STORE, type ReleaseStore } from '../../app-builds/releases/queries';
import type { AppBuildApp } from '../../app-builds/queries';
import type { ReleasePreflight } from '../queries';

/** What was asked for: one build to one target, or the application's newest to its store. */
export type ReleaseRequest =
  | { kind: 'build'; buildId: string; target: ReleasePreflight['target'] }
  | { kind: 'latest'; app: AppBuildApp; store: ReleaseStore };

const PLAY_TRACK: Record<string, string> = { PLAY_INTERNAL: 'INTERNAL', PLAY_CLOSED: 'CLOSED', PLAY_PRODUCTION: 'PRODUCTION' };
const APPLE_TRACK: Record<string, string> = { TESTFLIGHT: 'TESTFLIGHT', APP_REVIEW: 'APP_STORE' };

/**
 * Send what the dialog showed. The confirmation carries exactly what the server
 * gave it, and one key per opening of the dialog: pressing twice, or a retry
 * after a dropped connection, is the same release.
 */
export function useReleaseAction(onReleased: () => void) {
  const { t } = useTranslation();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [pushPlay, play] = useMutation(PUSH_APP_BUILD_TO_PLAY_STORE);
  const [pushApple, apple] = useMutation(PUSH_APP_BUILD_TO_APP_STORE);
  const [submitLatest, latest] = useMutation(SUBMIT_LATEST_BUILD_TO_STORE);

  const send = (request: ReleaseRequest, preflight: ReleasePreflight, rolloutPct: number | null) => {
    const confirm = {
      app: preflight.app,
      identifier: preflight.identifier,
      version: preflight.version,
      idempotency_key: idempotencyKey,
    };
    if (request.kind === 'latest') {
      return submitLatest({ variables: { store: request.store, app: request.app, confirm } });
    }
    const id = request.buildId;
    if (preflight.store === 'APP_STORE') {
      return pushApple({ variables: { id, track: APPLE_TRACK[request.target], confirm } });
    }
    return pushPlay({ variables: { id, track: PLAY_TRACK[request.target], rollout_pct: rolloutPct, confirm } });
  };

  const release = async (request: ReleaseRequest, preflight: ReleasePreflight, rolloutPct: number | null) => {
    try {
      await send(request, preflight, rolloutPct);
      // The server has only queued it: success is what the build's own row says once the store accepts.
      notify(t('techMobile.releaseQueued', { vars: { build: preflight.build_no, version: preflight.version } }), 'info', 8000);
      onReleased();
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return { release, busy: play.loading || apple.loading || latest.loading };
}
