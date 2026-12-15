import { escapeXml } from '../call.twiml';

/**
 * VobizXML for CRM calls. Every document is a `<Response>`; values are
 * escaped, URLs included (a stream URL carries `&` in its token query).
 */

const DOC = '<?xml version="1.0" encoding="UTF-8"?>';
/** Seconds the agent's phone rings before the bridge gives up. */
const AGENT_RING_SECONDS = 30;
/** A whole call, in seconds: Record's own default stops after one minute. */
const MAX_RECORDING_SECONDS = 14_400;
/** Telephone audio both ways: what Sarvam's STT and TTS speak natively. */
export const STREAM_CONTENT_TYPE = 'audio/x-mulaw;rate=8000';

const wrap = (...parts: string[]) => `${DOC}<Response>${parts.join('')}</Response>`;

/** Last-resort spoken line, in Vobiz's own voice, then hang up. */
export const vobizSayHangup = (line: string): string => wrap(`<Speak>${escapeXml(line)}</Speak>`, '<Hangup/>');

/** An empty document: what Record's `action` and status callbacks answer. */
export const VOBIZ_EMPTY = wrap();

export interface VobizRecordOpts {
  /** Receives `RecordStop` with the recording's URL once the call ends. */
  callbackUrl: string;
  /** Receives the first event; answers {@link VOBIZ_EMPTY} since redirect is off. */
  actionUrl: string;
}

/**
 * Record the whole session in the background: `recordSession` keeps it going
 * while the next element (the bridge or the AI stream) runs, and
 * `redirect="false"` stops Vobiz fetching new XML from `action`.
 */
export const recordSessionXml = (opts: VobizRecordOpts): string =>
  `<Record recordSession="true" redirect="false" playBeep="false" fileFormat="mp3" maxLength="${MAX_RECORDING_SECONDS}" timeout="${MAX_RECORDING_SECONDS}" action="${escapeXml(opts.actionUrl)}" callbackUrl="${escapeXml(opts.callbackUrl)}" callbackMethod="POST"/>`;

/**
 * Listen-only stream for live transcription: both directions of the lead's
 * line, so the transcript can tell the lead (inbound) from the agent
 * (outbound). Not bidirectional, so the document carries on to the bridge.
 */
const listenStreamXml = (url: string, statusUrl: string) =>
  `<Stream bidirectional="false" audioTrack="both" contentType="${STREAM_CONTENT_TYPE}" statusCallbackUrl="${escapeXml(statusUrl)}" statusCallbackMethod="POST">${escapeXml(url)}</Stream>`;

/**
 * Portal call, lead leg answered: the recording notice (only when the call is
 * recorded or transcribed), the background recording and transcription, then
 * the agent's phone is dialled and bridged in. When the bridge ends Vobiz
 * fetches `actionUrl` for what comes next ({@link vobizDialResultXml}).
 */
export function vobizPortalXml(opts: {
  notice: string | null;
  record: VobizRecordOpts | null;
  listen: { url: string; statusUrl: string } | null;
  dial: { agent: string; callerId: string; actionUrl: string };
}): string {
  const noticed = opts.notice && (opts.record || opts.listen) ? `<Speak>${escapeXml(opts.notice)}</Speak>` : '';
  return wrap(
    noticed,
    opts.record ? recordSessionXml(opts.record) : '',
    opts.listen ? listenStreamXml(opts.listen.url, opts.listen.statusUrl) : '',
    `<Dial callerId="${escapeXml(opts.dial.callerId)}" timeout="${AGENT_RING_SECONDS}" action="${escapeXml(opts.dial.actionUrl)}" method="POST">`,
    `<Number>${escapeXml(opts.dial.agent)}</Number>`,
    '</Dial>'
  );
}

/** Seconds a dialled phone rings before the bridge gives up: about what a normal phone call rings for. */
const DIAL_RING_SECONDS = 45;

/** The recording notice alone: what `confirmSound` plays to the person who just picked up. */
export const vobizNoticeXml = (notice: string): string => wrap(`<Speak>${escapeXml(notice)}</Speak>`);

/**
 * Bridge the answered caller (the A leg) to another phone, like a normal call:
 * the caller hears real ringback, the other phone shows `callerId`, and
 * `callbackUrl` hears `DialAnswer` the moment it is picked up (the call clock
 * starts there). Recording starts on that answer too, so ringing is never
 * recorded, and `noticeUrl` (confirmSound) plays the recording notice to the
 * person who picked up before they are joined. `action` decides what follows.
 */
export function vobizBridgeXml(opts: {
  to: string;
  callerId: string;
  /** Null: no result hook (the call simply ends when the bridge does). */
  actionUrl: string | null;
  /** Null: no live answer/hangup events. */
  callbackUrl: string | null;
  noticeUrl: string | null;
  /** Spoken to the caller first (an incoming call's recording notice). */
  greeting?: string | null;
  record: VobizRecordOpts | null;
  listen: { url: string; statusUrl: string } | null;
  ringSeconds?: number;
}): string {
  const confirm = opts.noticeUrl ? ` confirmSound="${escapeXml(opts.noticeUrl)}"` : '';
  const record = opts.record ? recordSessionXml(opts.record).replace('<Record ', '<Record startOnDialAnswer="true" ') : '';
  const action = opts.actionUrl ? ` action="${escapeXml(opts.actionUrl)}" method="POST" redirect="true"` : '';
  const events = opts.callbackUrl ? ` callbackUrl="${escapeXml(opts.callbackUrl)}" callbackMethod="POST"` : '';
  return wrap(
    opts.greeting ? `<Speak>${escapeXml(opts.greeting)}</Speak>` : '',
    record,
    opts.listen ? listenStreamXml(opts.listen.url, opts.listen.statusUrl) : '',
    `<Dial callerId="${escapeXml(opts.callerId)}" timeout="${opts.ringSeconds ?? DIAL_RING_SECONDS}"${action}${events}${confirm}>`,
    `<Number>${escapeXml(opts.to)}</Number>`,
    '</Dial>'
  );
}

/** What follows a bridge the agent took: the call simply ends. (One the agent never joined gets {@link vobizSayHangup}.) */
export const VOBIZ_HANGUP = wrap('<Hangup/>');

/**
 * AI call, lead answered: record in the background, then hand the call's
 * audio to the real-time agent over a bidirectional stream. `keepCallAlive`
 * holds the call open while the stream runs; the agent speaks the recording
 * notice itself, in its own voice, so the lead hears one voice throughout.
 */
export function vobizAiXml(opts: { record: VobizRecordOpts | null; streamUrl: string; statusUrl: string }): string {
  return wrap(
    opts.record ? recordSessionXml(opts.record) : '',
    `<Stream bidirectional="true" keepCallAlive="true" contentType="${STREAM_CONTENT_TYPE}" statusCallbackUrl="${escapeXml(opts.statusUrl)}" statusCallbackMethod="POST">${escapeXml(opts.streamUrl)}</Stream>`
  );
}
