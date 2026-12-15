import type WebSocket from 'ws';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { callEventService } from '../events/callEvent.service';
import { vobizCallSettings } from '../vobiz/vobiz.config';
import { CarrierStream } from './carrier.stream';
import { realtimeSettings, sttLanguage } from './realtime.settings';
import { SarvamStt } from './sarvam.stt';
import { TranscriptWriter } from './transcript.writer';

/**
 * Live transcription of a Vobiz portal call. The stream carries both
 * directions of the lead's line: inbound is the lead, outbound is everything
 * reaching them, i.e. the agent. Each direction has its own speech-to-text
 * socket, so the transcript is split by speaker as it is spoken.
 *
 * An agent-first call streams the AGENT's line (its A leg, `a_leg: AGENT`),
 * so there the directions swap: inbound is the agent, outbound the lead.
 */
export class ListenSession {
  private lead: SarvamStt | null = null;
  private agent: SarvamStt | null = null;
  private transcript: TranscriptWriter;
  private finished = false;
  /** The streamed line is the agent's own (agent-first call). */
  private agentLine = false;
  private readonly carrier: CarrierStream;

  constructor(
    socket: WebSocket,
    private readonly logId: string
  ) {
    this.transcript = new TranscriptWriter(logId);
    this.carrier = new CarrierStream(socket, {
      onStart: () => {
        this.begin().catch((error: unknown) => this.warn(error instanceof Error ? error.message : 'Live transcription could not start'));
      },
      onAudio: (audio, track) => ((track === 'outbound') === this.agentLine ? this.lead : this.agent)?.sendAudio(audio),
      onClose: () => {
        this.finish().catch((error: unknown) => logs.server.error('vobiz', 'listen-session', { error, log_id: logId }));
      },
    });
  }

  private warn(message: string): void {
    callEventService.record({ log_id: this.logId, provider: 'VOBIZ', mode: 'PORTAL', kind: 'STREAM', level: 'WARN', message });
  }

  private async begin(): Promise<void> {
    const [settings, callSettings, log, meta] = await Promise.all([
      realtimeSettings(),
      vobizCallSettings(),
      communicationLogService.get(this.logId),
      communicationLogService.getMetadata(this.logId),
    ]);
    this.agentLine = meta?.a_leg === 'AGENT';
    if (!settings.apiKey) throw new Error('Servam AI is not configured, so this call is not transcribed live');
    this.transcript.setOwner(log?.created_by ?? '');
    const language = sttLanguage(callSettings.language);
    const socketFor = (speaker: 'LEAD' | 'AGENT') =>
      new SarvamStt(settings, language, {
        onFinal: (text) => this.transcript.add(speaker, text),
        onError: (message) => this.warn(`Live transcription (${speaker.toLowerCase()}): ${message}`),
      });
    this.lead = socketFor('LEAD');
    this.agent = socketFor('AGENT');
    await Promise.all([this.lead.connect(), this.agent.connect()]);
    callEventService.record({ log_id: this.logId, provider: 'VOBIZ', mode: 'PORTAL', kind: 'STREAM', message: 'Live transcription started' });
  }

  private async finish(): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    this.carrier.close();
    this.lead?.close();
    this.agent?.close();
    // The last utterance of each side may still be on its way.
    await new Promise((resolve) => setTimeout(resolve, 2_500).unref());
    await this.transcript.finish();
  }
}
