import type WebSocket from 'ws';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { CALL_WORKFLOW_LIMITS } from '@modules/crm/callWorkflow/callWorkflow.constants';
import { CallWorkflowSession } from '@modules/crm/callWorkflow/callWorkflow.runtime';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { openaiChatStream, type StreamChatResult, type StreamMessage } from '@services/openai/openai.stream';
import type { StreamedToolCall } from '@services/openai/openai.sse';
import { callEventService } from '../events/callEvent.service';
import { endVobizCall } from '../vobiz/vobiz.lifecycle';
import { vobizCallSettings } from '../vobiz/vobiz.config';
import { CarrierStream } from './carrier.stream';
import { pickVoice, realtimeSettings, sttLanguage, ttsLanguage, type RealtimeSettings } from './realtime.settings';
import { SarvamStt } from './sarvam.stt';
import { SarvamTts } from './sarvam.tts';
import { SpeechChunker } from './speech.chunker';
import { TranscriptWriter } from './transcript.writer';

/**
 * One real-time AI call: the lead's audio streams to Sarvam's speech-to-text;
 * each finished utterance goes to the model as it is said; the model's reply
 * streams sentence by sentence into Sarvam's voice, whose audio streams back
 * onto the call. Nothing waits for a whole reply, which is what keeps the gap
 * between the lead stopping and the agent speaking near the model's own
 * first-token time.
 *
 * Barge-in: the moment the lead starts speaking over the agent, what is queued
 * on the line is dropped, the reply being written is stopped, and the voice
 * socket is replaced so no half-spoken text leaks into the next answer.
 */

interface Turn {
  id: number;
  heardAt: number;
  sttMs: number | null;
  firstTokenAt: number | null;
  firstAudioAt: number | null;
  abort: AbortController;
  spoken: string[];
  /** How many spoken pieces are already in the history (a workflow tool round writes them there). */
  mark: number;
  endCall: boolean;
}

type CallLog = Awaited<ReturnType<typeof communicationLogService.get>>;

const MAX_TURNS = 40;
const REPLY_MAX_TOKENS = 220;
const TURN_CHECKPOINT = 'turn-';

export class AiCallSession {
  private carrier: CarrierStream;
  private stt: SarvamStt | null = null;
  private tts: SarvamTts | null = null;
  private settings: RealtimeSettings | null = null;
  private system = '';
  private model = '';
  private voice = '';
  private language = 'hi-IN';
  private userId = '';
  private history: StreamMessage[] = [];
  private turn: Turn | null = null;
  private turnCount = 0;
  private speechEndAt: number | null = null;
  private transcript: TranscriptWriter;
  private finished = false;
  private maxTimer: NodeJS.Timeout | null = null;
  /** The Dynamic Content workflows of this call, or null when none is active. */
  private workflows: CallWorkflowSession | null = null;

  constructor(
    socket: WebSocket,
    private readonly logId: string
  ) {
    this.transcript = new TranscriptWriter(logId);
    this.carrier = new CarrierStream(socket, {
      onStart: () => {
        this.begin().catch((error: unknown) => this.fail(error instanceof Error ? error.message : 'The AI call could not start'));
      },
      onAudio: (audio) => this.stt?.sendAudio(audio),
      onPlayed: (name) => this.played(name),
      onClose: () => {
        this.finish().catch((error: unknown) => logs.server.error('vobiz', 'ai-session', { error, log_id: logId }));
      },
    });
  }

  private event(kind: 'AI_TURN' | 'STREAM' | 'ERROR', message: string, extra: Parameters<typeof callEventService.record>[0]['latency'] = undefined, level: 'INFO' | 'WARN' | 'ERROR' = 'INFO') {
    callEventService.record({ log_id: this.logId, provider: 'VOBIZ', mode: 'AI', kind, level, message, latency: extra });
  }

  /** Load the script and settings, open both Sarvam sockets, then open the conversation. */
  private async begin(): Promise<void> {
    const meta = (await communicationLogService.getMetadata(this.logId)) ?? {};
    const log = await communicationLogService.get(this.logId);
    this.userId = log?.created_by ?? '';
    this.transcript.setOwner(this.userId);
    const [settings, prompt, rules, callSettings] = await Promise.all([
      realtimeSettings(),
      callPromptService.resolveContext(typeof meta.prompt_id === 'string' ? meta.prompt_id : ''),
      resolvePrompt('crm.call_realtime_rules'),
      vobizCallSettings(),
    ]);
    if (!prompt) throw new Error('The AI call script is missing or inactive');
    if (!settings.apiKey) throw new Error('Servam AI is not configured: set its API key in the Tech portal');
    this.settings = settings;
    this.model = typeof meta.ai_model === 'string' ? meta.ai_model : '';
    this.voice = pickVoice(typeof meta.voice === 'string' ? meta.voice : '', settings);
    const language = typeof meta.language === 'string' ? meta.language : prompt.language;
    this.language = ttsLanguage(language);
    this.workflows = await this.loadWorkflows(log);
    const dynamic = this.workflows ? `${this.workflows.instructions()}\n\n` : '';
    this.system = `${prompt.context}\n\n${dynamic}${rules.content}`;

    const started = Date.now();
    this.stt = new SarvamStt(settings, sttLanguage(language), {
      onSpeechStart: () => this.bargeIn(),
      onSpeechEnd: () => {
        this.speechEndAt = Date.now();
      },
      onFinal: (text) => this.heard(text),
      onError: (message, fatal) => this.event('ERROR', `Speech-to-text: ${message}`, undefined, fatal ? 'ERROR' : 'WARN'),
    });
    this.tts = this.newVoice();
    await Promise.all([this.stt.connect(), this.tts.connect()]);
    this.event('STREAM', `Real-time voice ready (${settings.sttModel}, ${settings.ttsModel}, voice ${this.voice})`, { total_ms: Date.now() - started });

    this.maxTimer = setTimeout(() => this.hangUp('The call reached its time limit'), settings.maxCallMs);
    this.maxTimer.unref();
    // The agent opens: the recording notice in its own voice, then its greeting.
    if (callSettings.record) this.say(callSettings.notice);
    this.respond(null);
  }

  /** The active Dynamic Content workflows, read for this lead. A workflow that fails to load never stops the call. */
  private async loadWorkflows(log: CallLog): Promise<CallWorkflowSession | null> {
    if (!log) return null;
    try {
      return await CallWorkflowSession.load({ log_id: this.logId, provider: 'VOBIZ', entity_type: log.entity_type, lead_id: log.entity_id, agent_id: this.userId });
    } catch (error) {
      this.event('ERROR', `Dynamic workflows could not load: ${error instanceof Error ? error.message : 'unknown error'}`, undefined, 'WARN');
      return null;
    }
  }

  private newVoice(): SarvamTts {
    if (!this.settings) throw new Error('Not ready');
    return new SarvamTts(this.settings, this.voice, this.language, {
      onAudio: (audio) => this.audio(audio),
      onFlushed: () => this.flushed(),
      onError: (message) => this.event('ERROR', `Text-to-speech: ${message}`, undefined, 'WARN'),
    });
  }

  /** Speak a fixed line straight away (the recording notice). */
  private say(line: string): void {
    this.tts?.speak(line);
    this.transcript.add('AGENT', line);
  }

  /** The lead finished an utterance. */
  private heard(text: string): void {
    if (this.finished) return;
    this.transcript.add('LEAD', text);
    if (this.turnCount >= MAX_TURNS) {
      this.hangUp('The conversation reached its turn limit');
      return;
    }
    this.respond(text);
  }

  /** Write and speak the agent's next reply; `said` is null for the opening line. */
  private respond(said: string | null): void {
    this.cancelTurn();
    if (said) this.history.push({ role: 'user', content: said });
    const heardAt = Date.now();
    const turn: Turn = {
      id: ++this.turnCount,
      heardAt,
      sttMs: said && this.speechEndAt ? heardAt - this.speechEndAt : null,
      firstTokenAt: null,
      firstAudioAt: null,
      abort: new AbortController(),
      spoken: [],
      mark: 0,
      endCall: false,
    };
    this.turn = turn;
    this.stream(turn, new SpeechChunker(), 0);
  }

  /**
   * One model round of a reply. With Dynamic Content workflows the model may
   * answer with tool calls (enter a workflow, move to a node, read data, run an
   * action): they are answered and the reply goes on in the next round.
   */
  private stream(turn: Turn, chunker: SpeechChunker, round: number): void {
    const workflows = this.workflows;
    openaiChatStream({
      task: 'crm.call_assistant',
      messages: [{ role: 'system', content: this.system }, ...this.history],
      ...(workflows ? { tools: workflows.tools() } : {}),
      model: this.model || undefined,
      temperature: 0.5,
      max_tokens: REPLY_MAX_TOKENS,
      user_id: this.userId || undefined,
      detail: `CRM AI call ${this.logId}`,
      signal: turn.abort.signal,
      onDelta: (delta) => {
        if (this.turn !== turn) return;
        turn.firstTokenAt ??= Date.now();
        for (const piece of chunker.push(delta)) this.speakPiece(turn, piece);
      },
    })
      .then(async (result) => {
        if (this.turn !== turn) return;
        if (workflows && result.ok && result.toolCalls.length > 0) {
          if (round < CALL_WORKFLOW_LIMITS.tool_rounds) {
            await this.useTools(turn, chunker, result.toolCalls, workflows);
            if (this.turn === turn) this.stream(turn, chunker, round + 1);
            return;
          }
          this.event('ERROR', 'The AI took too many workflow steps in one reply', undefined, 'WARN');
        }
        this.endReply(turn, chunker, result);
      })
      .catch((error: unknown) => this.event('ERROR', `Model: ${error instanceof Error ? error.message : 'failed'}`, undefined, 'WARN'));
  }

  /** Answer a round's tool calls; what was said before them goes into the history with the calls. */
  private async useTools(turn: Turn, chunker: SpeechChunker, calls: StreamedToolCall[], workflows: CallWorkflowSession): Promise<void> {
    const rest = chunker.finish();
    if (rest) this.speakPiece(turn, rest);
    const said = turn.spoken.slice(turn.mark).join(' ');
    turn.mark = turn.spoken.length;
    const results = await workflows.answer(calls);
    this.history.push(
      {
        role: 'assistant',
        content: said || null,
        tool_calls: calls.map((call) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } })),
      },
      ...results
    );
  }

  private endReply(turn: Turn, chunker: SpeechChunker, result: StreamChatResult): void {
    const rest = chunker.finish();
    if (rest) this.speakPiece(turn, rest);
    turn.endCall = chunker.endRequested;
    if (!result.ok) {
      this.event('ERROR', `Model: ${result.message}`, undefined, 'WARN');
      if (turn.spoken.length === 0) this.speakPiece(turn, 'Sorry, could you please say that again?');
    }
    const reply = turn.spoken.slice(turn.mark).join(' ');
    if (reply) this.history.push({ role: 'assistant', content: reply });
    this.tts?.flush();
  }

  private speakPiece(turn: Turn, piece: string): void {
    turn.spoken.push(piece);
    this.tts?.speak(piece);
  }

  private audio(mulaw: Buffer): void {
    const turn = this.turn;
    if (turn && turn.firstAudioAt === null) turn.firstAudioAt = Date.now();
    this.carrier.play(mulaw);
  }

  /** The voice finished a flush: mark the end of this reply on the line. */
  private flushed(): void {
    if (this.turn) this.carrier.checkpoint(`${TURN_CHECKPOINT}${this.turn.id}`);
  }

  /** The lead has heard a whole reply. */
  private played(name: string): void {
    const turn = this.turn;
    if (!turn || name !== `${TURN_CHECKPOINT}${turn.id}`) return;
    this.closeTurn(turn);
    if (turn.endCall) this.hangUp('The agent ended the conversation');
  }

  /** Record a finished reply: its words on the transcript, its latency on the timeline. */
  private closeTurn(turn: Turn): void {
    const text = turn.spoken.join(' ');
    if (text) this.transcript.add('AGENT', text);
    const llm = turn.firstTokenAt ? turn.firstTokenAt - turn.heardAt : null;
    const voice = turn.firstAudioAt && turn.firstTokenAt ? turn.firstAudioAt - turn.firstTokenAt : null;
    this.event('AI_TURN', `Turn ${turn.id}`, {
      stt_ms: turn.sttMs,
      llm_first_token_ms: llm,
      tts_first_audio_ms: voice,
      total_ms: turn.firstAudioAt ? turn.firstAudioAt - (turn.heardAt - (turn.sttMs ?? 0)) : null,
    });
    if (this.turn === turn) this.turn = null;
  }

  /** The lead spoke over the agent: stop talking and stop writing. */
  private bargeIn(): void {
    const turn = this.turn;
    if (!turn) return;
    this.carrier.clear();
    this.cancelTurn();
  }

  private cancelTurn(): void {
    const turn = this.turn;
    if (!turn) return;
    this.turn = null;
    turn.abort.abort();
    if (turn.spoken.length > 0) this.transcript.add('AGENT', `${turn.spoken.join(' ')} …`);
    const unrecorded = turn.spoken.slice(turn.mark);
    if (unrecorded.length > 0) this.history.push({ role: 'assistant', content: unrecorded.join(' ') });
    // Text still buffered in the voice would come out with the next reply: start a fresh socket.
    this.tts?.close();
    this.tts = this.newVoice();
    this.tts.connect().catch((error: unknown) => this.event('ERROR', `Text-to-speech: ${error instanceof Error ? error.message : 'reconnect failed'}`, undefined, 'ERROR'));
  }

  private hangUp(reason: string): void {
    endVobizCall(this.logId, reason).catch((error: unknown) => logs.server.warn('vobiz', 'ai-session', { error, log_id: this.logId }));
  }

  private fail(message: string): void {
    this.event('ERROR', message, undefined, 'ERROR');
    communicationLogService.update(this.logId, { error_message: message }).catch(() => null);
    this.hangUp(message);
  }

  /** The stream closed (the call ended): close the sockets, keep the transcript, start the summary. */
  private async finish(): Promise<void> {
    if (this.finished) return;
    this.finished = true;
    if (this.maxTimer) clearTimeout(this.maxTimer);
    if (this.turn) this.closeTurn(this.turn);
    this.stt?.close();
    this.tts?.close();
    await communicationLogService.update(this.logId, { metadata: { ai_history: this.history.slice(-MAX_TURNS * 2) } });
    await this.transcript.finish();
    this.event('STREAM', `Real-time session ended after ${this.turnCount} turns`);
  }
}
