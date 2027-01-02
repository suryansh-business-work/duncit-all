/**
 * The Ask Duncit steps both apps run the same way around the thread reducers:
 * opening a conversation, loading the page above, and dictation. Plain
 * functions over setters, so mWeb's and the native app's hooks only wire them
 * to their own GraphQL client and logger.
 */
import {
  applyActionEvent,
  applyRating,
  emptyThread,
  prependOlder,
  streamingIdOf,
  voiceErrorKey,
  type AskDuncitMessageView,
  type AskDuncitThreadState,
} from './ask-duncit';
import { VOICE_ERROR_KEYS } from './ask-duncit-copy';
import { endDictation, type DictationBox, type DictationEnd, type DictationVoice } from './dictation';

export interface AskDuncitPage {
  items: AskDuncitMessageView[];
  hasMore: boolean;
}

export type AskDuncitFetchPage = (conversationId: string, before?: string) => Promise<AskDuncitPage>;

export interface AskDuncitThreadSetters {
  setThread: (next: AskDuncitThreadState | ((prev: AskDuncitThreadState) => AskDuncitThreadState)) => void;
  setLoading: (loading: boolean) => void;
  onError: (error: unknown) => void;
}

/**
 * Open a conversation: its newest page replaces the thread, which is emptied
 * first so the one left behind is neither shown nor written to meanwhile. The conversation
 * already on screen (the one the first send just created) is kept as it is.
 * Returns the cancel function for the effect's cleanup.
 */
export function openAskDuncitThread(
  conversationId: string | null,
  current: AskDuncitThreadState,
  fetchPage: AskDuncitFetchPage,
  io: AskDuncitThreadSetters & { setLoadError: (failed: boolean) => void },
): () => void {
  let cancelled = false;
  const cancel = () => {
    cancelled = true;
  };
  if (!conversationId) {
    io.setThread(emptyThread(null));
    return cancel;
  }
  if (current.conversationId === conversationId && current.messages.length) return cancel;
  if (current.conversationId !== conversationId) io.setThread(emptyThread(conversationId));
  io.setLoading(true);
  io.setLoadError(false);
  fetchPage(conversationId)
    .then((page) => {
      if (!cancelled) io.setThread({ ...emptyThread(conversationId), messages: page.items, hasMore: page.hasMore, streamingId: streamingIdOf(page.items) });
    })
    .catch((error: unknown) => {
      io.onError(error);
      if (!cancelled) io.setLoadError(true);
    })
    .finally(() => {
      if (!cancelled) io.setLoading(false);
    });
  return cancel;
}

/** The page above the oldest stored message; temporary ids never reach the server. */
export async function loadOlderAskDuncit(
  current: AskDuncitThreadState,
  busy: boolean,
  fetchPage: AskDuncitFetchPage,
  io: AskDuncitThreadSetters,
): Promise<void> {
  if (!current.conversationId || !current.hasMore || busy) return;
  const first = current.messages.find((m) => !m.id.startsWith('temp-'));
  io.setLoading(true);
  try {
    const page = await fetchPage(current.conversationId, first?.id);
    // Another conversation may have been opened while this page was on its way.
    io.setThread((prev) => (prev.conversationId === current.conversationId ? prependOlder(prev, page.items, page.hasMore) : prev));
  } catch (error) {
    io.onError(error);
  } finally {
    io.setLoading(false);
  }
}

export type AskDuncitFetchMessage = (messageId: string) => Promise<AskDuncitMessageView | null | undefined>;

type AskDuncitThreadIo = Pick<AskDuncitThreadSetters, 'setThread' | 'onError'>;

/**
 * An approval or an undo that failed may still have happened (the reply was lost), or the proposal
 * may have expired or been decided on another device: read the answer carrying it again.
 * Resolves to the proposal's status now, or null when it could not be read.
 */
export async function refreshAskDuncitAction(
  current: AskDuncitThreadState,
  actionId: string,
  fetchMessage: AskDuncitFetchMessage,
  io: AskDuncitThreadIo,
): Promise<string | null> {
  const carries = (m: AskDuncitMessageView) => m.actions.some((a) => a.id === actionId);
  const owner = current.messages.find(carries);
  if (!owner) return null;
  try {
    const fresh = (await fetchMessage(owner.id))?.actions.find((a) => a.id === actionId);
    if (!fresh) return null;
    io.setThread((prev) => (prev.messages.some(carries) ? applyActionEvent(prev, fresh) : prev));
    return fresh.status;
  } catch (error) {
    io.onError(error);
    return null;
  }
}

/** Light the thumb at once; one the server did not save goes back to what it was. */
export async function rateAskDuncitAnswer(messageId: string, rating: string, save: () => Promise<unknown>, io: AskDuncitThreadIo): Promise<void> {
  let before: string | null = null;
  io.setThread((prev) => {
    before = prev.messages.find((m) => m.id === messageId)?.feedback_rating ?? null;
    return applyRating(prev, messageId, rating);
  });
  try {
    await save();
  } catch (error) {
    // Only this tap is taken back: a later one on the other thumb stays.
    io.setThread((prev) => (prev.messages.some((m) => m.id === messageId && m.feedback_rating === rating) ? applyRating(prev, messageId, before) : prev));
    io.onError(error);
  }
}

/**
 * The composer empties as it hands a message over. One the server never took (`false`, or a send
 * that broke) is put back.
 */
export function restoreUnsentAskDuncit(sent: void | Promise<boolean>, restore: () => void): void {
  Promise.resolve(sent).then((ok) => {
    if (ok === false) restore();
  }, restore);
}

/** The mic: start listening. Resolves to the copy key of why it could not, or null. */
export async function startAskDuncitDictation(start: () => Promise<string | null>): Promise<string | null> {
  const refused = await start();
  return refused ? voiceErrorKey(refused) : null;
}

/**
 * The recording bar's three buttons: throw it away, put what was said in the
 * box, or send it at once. Resolves to the copy key of the error to show, or null.
 */
export async function endAskDuncitDictation(end: DictationEnd, voice: DictationVoice, box: DictationBox): Promise<string | null> {
  try {
    return (await endDictation(end, voice, box)) ? null : VOICE_ERROR_KEYS.FAILED;
  } catch {
    return VOICE_ERROR_KEYS.FAILED;
  }
}
