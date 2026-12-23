import { useCallback, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { createLogger, fireAndForget } from '@duncit/logs';
import { RECORDS_PER_GROUP } from './constants';
import { GLOBAL_SEARCH_AI } from './queries';
import type { GlobalSearchAiData } from './types';

const logger = createLogger('portal');

/**
 * The AI search: runs only when the question is sent (a model call costs money,
 * so it never fires as the person types), and again when they send it again.
 */
export function useAiSearch(enabled: boolean) {
  const [question, setQuestion] = useState('');
  const { data, loading, error, refetch } = useQuery<{ globalSearchAi: GlobalSearchAiData }>(GLOBAL_SEARCH_AI, {
    variables: { question, per_group: RECORDS_PER_GROUP },
    skip: !enabled || question === '',
    fetchPolicy: 'network-only',
    notifyOnNetworkStatusChange: true,
  });
  const reset = useCallback(() => setQuestion(''), []);
  return {
    asked: question,
    result: question ? (data?.globalSearchAi ?? null) : null,
    pending: question !== '' && loading,
    error: question !== '' && !loading ? (error ?? null) : null,
    ask: (text: string) => {
      const next = text.trim();
      if (next === question && next !== '') fireAndForget(refetch(), logger, 'GlobalSearch', 'askAgain');
      else setQuestion(next);
    },
    retry: () => fireAndForget(refetch(), logger, 'GlobalSearch', 'retryAi'),
    reset,
  };
}
