import { useRef, useState } from 'react';
import { logs } from '@duncit/logs';

import { haptics } from '@/services/haptics';

/** One turn already shown: the person's words, or the answer with what came with it. */
export interface ChatTurn<Reply> {
  id: string;
  mine: boolean;
  content: string;
  reply?: Reply;
}

/** A turn as it goes back for context: its text alone. */
export interface HistoryTurn<Bot extends string> {
  role: 'USER' | Bot;
  content: string;
}

/**
 * One conversation, kept on this screen only, as in the portal: somebody asks,
 * acts on the answer and is gone. Only the TEXT of each turn goes back for
 * context, never what came with it. What the Agent made is already a row in
 * the database; replaying it would invite the model to talk about it as though
 * it were about to make it again.
 */
export function useChatTurns<Bot extends string, Reply extends { answer: string }>(
  bot: Bot,
  ask: (message: string, history: HistoryTurn<Bot>[]) => Promise<Reply>,
) {
  const [turns, setTurns] = useState<ChatTurn<Reply>[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A counter, not the number of turns: a failed turn leaves its question in
  // the thread, so an id made of the length would repeat.
  const seq = useRef(0);
  // Start over while an answer is on its way: that answer belongs to the old thread.
  const thread = useRef(0);

  const add = (mine: boolean, content: string, reply?: Reply) => {
    seq.current += 1;
    const turn = { id: `t${seq.current}`, mine, content, reply };
    setTurns((current) => [...current, turn]);
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    const own = thread.current;
    // Read before the new turn is added: it travels in `message`, not twice.
    const history = turns.map((turn) => ({
      role: turn.mine ? ('USER' as const) : bot,
      content: turn.content,
    }));
    setFailed(false);
    setBusy(true);
    add(true, message);
    try {
      const reply = await ask(message, history);
      if (own === thread.current) add(false, reply.answer, reply);
    } catch (error) {
      logs.crmApp.warn('crm-app/chat', 'send', { error, bot });
      if (own === thread.current) {
        haptics.error();
        setFailed(true);
      }
    } finally {
      if (own === thread.current) setBusy(false);
    }
  };

  const restart = () => {
    thread.current += 1;
    setTurns([]);
    setBusy(false);
    setFailed(false);
  };

  return { turns, busy, failed, send, restart, dismissError: () => setFailed(false) };
}
