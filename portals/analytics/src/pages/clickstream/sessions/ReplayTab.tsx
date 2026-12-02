import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import SessionsTable from '../common/SessionsTable';
import { useReasonPrompt } from '../common/useReasonPrompt';
import ReplayView from './replay/ReplayView';

/** The URL key a link to one session's replay carries. */
export const SESSION_PARAM = 'session';

/**
 * Session Replay: pick a recorded session (or arrive with `?session=`), say
 * why — replays are audited — then watch it.
 */
export default function ReplayTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const linked = params.get(SESSION_PARAM);
  const [open, setOpen] = useState<{ sessionId: string; reason: string } | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const asked = useRef<string | null>(null);

  const pick = useCallback(
    (sessionId: string) =>
      ask({
        title: t('analytics.clickstream.replay.reasonTitle'),
        description: t('analytics.clickstream.replay.reasonBody'),
        confirmLabel: t('analytics.clickstream.replay.watch'),
        onReason: (reason) => setOpen({ sessionId, reason }),
      }),
    [ask, t]
  );

  useEffect(() => {
    if (linked && asked.current !== linked) {
      asked.current = linked;
      pick(linked);
    }
  }, [linked, pick]);

  const close = () => {
    setOpen(null);
    const next = new URLSearchParams(params);
    next.delete(SESSION_PARAM);
    setParams(next, { replace: true });
  };

  return (
    <Stack spacing={2} data-testid="clickstream-replay-tab">
      {open ? (
        <>
          <Stack direction="row">
            <Chip label={t('analytics.clickstream.replay.watching', { vars: { id: open.sessionId } })} onDelete={close} data-testid="clickstream-replay-close" />
          </Stack>
          <ReplayView key={`${open.sessionId}:${open.reason}`} sessionId={open.sessionId} reason={open.reason} />
        </>
      ) : (
        <SessionsTable tableId="clickstream-replay-sessions" filter={filter} fixedFlags={{ has_replay: true }} toggles={['has_errors', 'has_frustration']} onPick={(row) => pick(row.session_id)} />
      )}
      {dialog}
    </Stack>
  );
}
