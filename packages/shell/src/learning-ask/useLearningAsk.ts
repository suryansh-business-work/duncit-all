import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useConfirm, notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOGGER, LEARNING_LOG_PAGE, messageOf } from '../learning-player/learning';
import { failureOf, userLine, type AskFailure } from './askLogic';
import { ASK_LEARNING_AI, CLEAR_LEARNING_AI_THREAD, LEARNING_AI_THREAD } from './queries';
import type { AskLearningAiData, ChatLine, ClearLearningAiThreadData, LearningAiAnswer, LearningAiThreadData } from './types';
import { fireAndForget } from '@duncit/logs';

export interface LearningAskOptions {
  portal?: string;
  tutorialId?: string;
  language?: 'en' | 'hi';
}

/** A question that was not answered, kept so "Try again" can ask it again. */
export interface FailedAsk {
  question: string;
  failure: AskFailure;
}

export type ThreadLoad = 'loading' | 'ready' | 'error';

type Outcome = { answer: LearningAiAnswer } | { failure: AskFailure };

/**
 * One person's Ask AI chat for a portal or a video: it reads the chat they
 * already have, asks and clears. A question's text goes only to the server and
 * is never logged. A new portal or video starts the chat again, and an answer
 * that arrives for the old one is dropped. A question that fails leaves the
 * chat as it was (the server saves nothing then) and can be asked again.
 */
export function useLearningAsk({ portal, tutorialId, language }: Readonly<LearningAskOptions>) {
  const client = useApolloClient();
  const confirm = useConfirm();
  const { t } = useTranslation();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [load, setLoad] = useState<ThreadLoad>('loading');
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<FailedAsk | null>(null);
  const epoch = useRef(0);
  const busy = useRef(false);
  const serial = useRef(0);

  const read = useCallback(
    async (mine: number) => {
      setLoad('loading');
      try {
        const { data } = await client.query<LearningAiThreadData>({
          query: LEARNING_AI_THREAD,
          variables: { portal: portal ?? null, tutorial_id: tutorialId ?? null },
          fetchPolicy: 'network-only',
        });
        if (!data) throw new Error('The chat came back empty');
        if (mine !== epoch.current) return;
        setThreadId(data.learningAiThread?.thread_id ?? null);
        setLines(data.learningAiThread?.messages ?? []);
        setLoad('ready');
      } catch (error) {
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'askThreadLoad', { message: messageOf(error) });
        if (mine === epoch.current) setLoad('error');
      }
    },
    [client, portal, tutorialId],
  );

  useEffect(() => {
    epoch.current += 1;
    busy.current = false;
    setLines([]);
    setThreadId(null);
    setPending(null);
    setFailed(null);
    fireAndForget(read(epoch.current), LEARNING_LOGGER, 'LearningAsk', 'read');
  }, [read]);

  /** One question to the server: its answer, or why there is none. Never throws; never logs the question. */
  const attempt = useCallback(
    async (question: string): Promise<Outcome> => {
      try {
        const input = { question, portal, tutorial_id: tutorialId, language, thread_id: threadId };
        const { data } = await client.mutate<AskLearningAiData>({ mutation: ASK_LEARNING_AI, variables: { input } });
        if (!data) throw new Error('The server sent no answer');
        return { answer: data.askLearningAi };
      } catch (error) {
        LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'askAi', { message: messageOf(error) });
        return { failure: failureOf(error) };
      }
    },
    [client, language, portal, threadId, tutorialId],
  );

  const ask = useCallback(
    async (question: string) => {
      if (busy.current) return;
      busy.current = true;
      const mine = epoch.current;
      setPending(question);
      setFailed(null);
      const outcome = await attempt(question);
      // The person moved to another portal or video meanwhile: this answer is not for the chat on screen.
      if (mine !== epoch.current) return;
      busy.current = false;
      setPending(null);
      if ('failure' in outcome) {
        setFailed({ question, failure: outcome.failure });
        return;
      }
      const { answer, thread_id: answeredIn, ...rest } = outcome.answer;
      serial.current += 1;
      setThreadId(answeredIn);
      setLines((before) => [
        ...before,
        userLine(`local-${serial.current}-q`, question),
        { id: `local-${serial.current}-a`, role: 'assistant', content: answer, ...rest },
      ]);
    },
    [attempt],
  );

  /** Deletes the chat after the person confirms; nothing is kept on the server. */
  const clear = useCallback(async () => {
    if (!threadId) return;
    const sure = await confirm({
      title: t('learning.ask.clearTitle'),
      message: t('learning.ask.clearBody'),
      confirmLabel: t('learning.ask.clearConfirm'),
      destructive: true,
    });
    if (!sure) return;
    try {
      const { data } = await client.mutate<ClearLearningAiThreadData>({ mutation: CLEAR_LEARNING_AI_THREAD, variables: { thread_id: threadId } });
      if (!data?.clearLearningAiThread) throw new Error('The server did not clear the chat');
      setLines([]);
      setThreadId(null);
      setFailed(null);
      notifySuccess(t('learning.ask.cleared'));
    } catch (error) {
      LEARNING_LOGGER.warn(LEARNING_LOG_PAGE, 'askClear', { message: messageOf(error) });
      notifyError(t('learning.ask.clearFailed'));
    }
  }, [client, confirm, t, threadId]);

  const reload = useCallback(() => read(epoch.current), [read]);

  return { lines, load, pending, failed, canClear: threadId !== null, ask, clear, reload };
}
