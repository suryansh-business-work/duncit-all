import { useRef } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { useNoteDictation } from './useNoteDictation';

/**
 * Speaking into a chat box. The mic toggles listening; Send calls `finish`
 * first, which stops listening and drops the words still on their way, so the
 * box Send just emptied is not filled again. Tapping the mic again listens anew.
 */
export function useComposerDictation(setText: (text: string) => void, page: string) {
  const muted = useRef(false);
  const dictation = useNoteDictation((text) => {
    if (!muted.current) setText(text);
  });

  const toggle = (typed: string) => {
    if (dictation.listening) {
      dictation.stop();
      return;
    }
    muted.current = false;
    fireAndForget(dictation.start(typed), logs.crmApp, page, 'dictation');
  };

  const finish = () => {
    muted.current = true;
    if (dictation.listening) dictation.stop();
  };

  return { ...dictation, toggle, finish };
}

export type ComposerDictation = ReturnType<typeof useComposerDictation>;
