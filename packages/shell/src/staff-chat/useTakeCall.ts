import { useEffect, useRef, useState } from 'react';
import type { CallPhase } from './useCall';
import type { RecordStage } from './useCallRecorder';

/**
 * Which call a recording was taken on.
 *
 * Saving it outlives the call, and somebody may be on the next one by the time
 * it is ready. Reading "the last call" then would hang a conversation with one
 * person on the line of another, so the row is settled when the recorded call
 * ends and never moves.
 */
export function useTakeCall(stage: RecordStage, phase: CallPhase, lastCallId: string | null): string | null {
  const [callId, setCallId] = useState<string | null>(null);
  const open = useRef(false);

  useEffect(() => {
    if (stage !== 'RECORDING') return;
    open.current = true;
    setCallId(null);
  }, [stage]);

  useEffect(() => {
    if (phase === 'ringing' || phase === 'incoming') open.current = false;
  }, [phase]);

  useEffect(() => {
    if (!open.current || !lastCallId) return;
    open.current = false;
    setCallId(lastCallId);
  }, [lastCallId, stage]);

  return callId;
}
