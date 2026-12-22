import { APP_STORE_SUBMIT_STEPS, AppBuildModel, type AppStoreStepKey, type IAppBuild, type IAppBuildAppStoreRelease, type IAppStoreStepState } from './appBuild.model';
import { isTransientAscError } from './appStoreConnect.gateway';
import { BuildNotReadyError } from './ascListing.gateway';

/**
 * What an App Review push has really done, step by step. A row says "submitted"
 * only from here and from the submit call answering, so a push that stopped
 * half way shows which half.
 */

/** The steps of a push nothing has run yet. A TestFlight push has none. */
export const pendingSteps = (track: IAppBuildAppStoreRelease['track']): IAppStoreStepState[] =>
  track === 'APP_STORE' ? APP_STORE_SUBMIT_STEPS.map((key) => ({ key, status: 'PENDING', detail: '' })) : [];

/** Every step in order, with one of them set. */
const withStep = (steps: IAppStoreStepState[], next: IAppStoreStepState): IAppStoreStepState[] =>
  APP_STORE_SUBMIT_STEPS.map((key) => {
    if (key === next.key) return next;
    const known = steps.find((s) => s.key === key);
    return { key, status: known?.status ?? 'PENDING', detail: known?.detail ?? '' };
  });

/** Run one step and record how it ended. A busy Apple, or a build still processing, is retried, so that is not a failed step. */
export async function trackedStep<T>(
  build: IAppBuild,
  index: number,
  entry: IAppBuildAppStoreRelease,
  key: AppStoreStepKey,
  run: () => Promise<T>
): Promise<T> {
  const record = async (status: IAppStoreStepState['status'], detail: string) => {
    entry.steps = withStep(entry.steps, { key, status, detail });
    await AppBuildModel.updateOne(
      { _id: build._id },
      { $set: { [`app_store_releases.${index}.steps`]: entry.steps, [`app_store_releases.${index}.heartbeat_at`]: new Date() } }
    );
  };
  let result: T;
  try {
    result = await run();
  } catch (err) {
    if (!isTransientAscError(err) && !(err instanceof BuildNotReadyError)) await record('FAILED', err instanceof Error ? err.message : String(err));
    throw err;
  }
  await record('DONE', '');
  return result;
}
