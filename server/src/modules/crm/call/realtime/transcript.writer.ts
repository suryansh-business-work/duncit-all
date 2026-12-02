import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import type { CallSpeaker } from '@modules/crm/communicationLog/communicationLog.model';
import { logs } from '@observability/log';
import { emitCallTranscript } from '../call.socket';
import { summarizeCallInBackground } from '../call.summary';

/**
 * Writes a real-time call's transcript as it is spoken: each utterance is
 * stored on the log (in order, by a running sequence) and pushed to the agent's
 * transcript panel live. When the call ends, the segments become the log's
 * transcript text and the AI summary starts.
 */
export class TranscriptWriter {
  private seq = 0;
  private owner = '';
  private writes: Promise<unknown> = Promise.resolve();

  constructor(private readonly logId: string) {}

  /** The agent who placed the call: the one whose panel shows it live. */
  setOwner(userId: string): void {
    this.owner = userId;
  }

  add(speaker: CallSpeaker, text: string): void {
    const clean = text.trim();
    if (!clean) return;
    const at = new Date();
    const segment = { seq: ++this.seq, track: speaker === 'LEAD' ? 'inbound' : 'outbound', speaker, text: clean, confidence: null, at };
    // One write at a time, so the stored order is the spoken order.
    this.writes = this.writes
      .then(() => communicationLogService.appendTranscriptSegment(this.logId, segment))
      .then((added) => {
        if (added) emitCallTranscript(this.owner, { log_id: this.logId, ...segment, at: at.toISOString() });
      })
      .catch((error: unknown) => logs.server.warn('crm', 'call-transcript', { error, log_id: this.logId, msg: 'Could not store a live segment' }));
  }

  /** The call ended: turn the segments into the transcript and summarise. */
  async finish(): Promise<void> {
    await this.writes;
    if (this.seq === 0) return;
    const finished = await communicationLogService.finalizeLiveTranscript(this.logId);
    if (finished) summarizeCallInBackground(this.logId);
  }
}
