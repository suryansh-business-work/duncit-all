import { useSession } from '@duncit/app-settings';
import { isLearningManager } from './learning';

/** Whether the signed-in person manages the training videos (the server checks every change again). */
export function useIsLearningManager(): boolean {
  const { roles } = useSession();
  return isLearningManager(roles);
}
