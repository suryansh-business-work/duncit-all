import { useQuery } from '@apollo/client/react';
import { DEFAULT_TUTORIAL_OPTIONS, type TutorialOptionFlags } from '@duncit/utils';
import { LEARNING_OPTIONS, type LearningOptionsData } from './queries';

/**
 * The actions Support has switched on. The defaults show until the answer
 * arrives, and if it never does: the server refuses a switched-off action
 * either way. Native twin: useTutorialOptions.
 */
export function useLearningOptions(): TutorialOptionFlags {
  const { data } = useQuery<LearningOptionsData>(LEARNING_OPTIONS, { fetchPolicy: 'cache-and-network' });
  return data?.tutorialOptions ?? DEFAULT_TUTORIAL_OPTIONS;
}
