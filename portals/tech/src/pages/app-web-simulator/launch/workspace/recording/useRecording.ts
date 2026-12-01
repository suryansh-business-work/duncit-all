import { useCallback, useState } from 'react';
import type { OperationVariables, TypedDocumentNode } from '@apollo/client';
import { useApolloClient, useQuery } from '@apollo/client/react';
import type { SimulatorRecordingStartInput } from '@duncit/gql-types';
import { useSimulatorAccess } from '../../../shared/access';
import { RECORDING_PENDING } from '../../../recordings/labels';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { usePolling } from '../../../studio/usePolling';
import type { WorkspaceSession } from '../queries';
import {
  MARK_RECORDING,
  PAUSE_RECORDING,
  RESTART_RECORDING,
  RESUME_RECORDING,
  SIMULATOR_RECORDING,
  START_RECORDING,
  STOP_RECORDING,
  type RecordingState,
} from './queries';

interface Answer {
  recording: RecordingState;
}

/**
 * The recording of this session: the one being made, or the last one made here.
 * The session forgets its recording once the file is ready, so this remembers it.
 */
export function useRecording(session: Pick<WorkspaceSession, 'id' | 'recording_id'>) {
  const client = useApolloClient();
  const { can } = useSimulatorAccess();
  const { busy, run } = useSimulatorAction('SimulatorRecording');
  const [latest, setLatest] = useState<RecordingState | null>(null);
  const [known, setKnown] = useState(session.recording_id);
  const [seen, setSeen] = useState(session.recording_id);
  // A scenario, or another window, may have started one. Only a change counts: what the
  // session said before a restart here is older than the answer to that restart.
  if (session.recording_id !== seen) {
    setSeen(session.recording_id);
    if (session.recording_id !== '') setKnown(session.recording_id);
  }

  const result = useQuery(SIMULATOR_RECORDING, { variables: { id: known }, skip: known === '' || !can('simulator.recordings.view'), fetchPolicy: 'cache-and-network' });
  const read = result.data?.simulatorRecording ?? null;
  const recording = read ?? (latest?.id === known ? latest : null);
  usePolling(result, read ? RECORDING_PENDING.has(read.status) : false);

  const act = useCallback(
    async <V extends OperationVariables>(operation: string, mutation: TypedDocumentNode<Answer, V>, variables: V, done?: string) => {
      const answer = await run(operation, () => client.mutate<Answer, OperationVariables>({ mutation, variables }), done);
      const next = answer?.data?.recording;
      if (!next) return false;
      setLatest(next);
      setKnown(next.id);
      return true;
    },
    [client, run],
  );

  const session_id = session.id;
  return {
    recording,
    busy,
    start: (input: SimulatorRecordingStartInput, done: string) => act('start', START_RECORDING, { session_id, input }, done),
    pause: () => act('pause', PAUSE_RECORDING, { session_id }),
    resume: () => act('resume', RESUME_RECORDING, { session_id }),
    stop: () => act('stop', STOP_RECORDING, { session_id }),
    restart: () => act('restart', RESTART_RECORDING, { session_id }),
    mark: (label: string, done: string) => act('mark', MARK_RECORDING, { session_id, label }, done),
  };
}
