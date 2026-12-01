import { useEffect, useState } from 'react';
import { DEFAULT_TUTORIAL_OPTIONS, type TutorialOptionFlags } from '@duncit/utils';
import { logs } from '@duncit/logs';

import { MobileTutorialOptionsDocument } from '@/graphql/tutorials';
import { graphqlRequest } from '@/services/graphql.client';

/**
 * The actions Support has switched on. The defaults show until the answer
 * arrives, and if it never does: the server refuses a switched-off action
 * either way. mWeb twin: useLearningOptions.
 */
export function useTutorialOptions(): TutorialOptionFlags {
  const [options, setOptions] = useState<TutorialOptionFlags>(DEFAULT_TUTORIAL_OPTIONS);
  useEffect(() => {
    let live = true;
    graphqlRequest(MobileTutorialOptionsDocument, {}, { auth: true })
      .then((data) => {
        if (live) setOptions(data.tutorialOptions);
      })
      .catch((error: unknown) => {
        logs.mobileApp.warn('useTutorialOptions', 'load', { error });
      });
    return () => {
      live = false;
    };
  }, []);
  return options;
}
