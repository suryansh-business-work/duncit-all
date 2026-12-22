import { AppBuildModel, type IAppBuild, type IAppBuildAppStoreRelease } from '../../appBuild.model';
import { pendingSteps, trackedStep } from '../../appStoreRelease.steps';

const build = { _id: 'b1' } as unknown as IAppBuild;
const written = () => (AppBuildModel.updateOne as jest.Mock).mock.calls.at(-1)?.[1].$set['app_store_releases.0.steps'];

beforeEach(() => {
  jest.spyOn(AppBuildModel, 'updateOne').mockResolvedValue({} as never);
});

describe('pendingSteps', () => {
  it('lists the four submit steps for App Review and none for TestFlight', () => {
    expect(pendingSteps('APP_STORE').map((s) => `${s.key}:${s.status}`)).toEqual(['VERSION:PENDING', 'BUILD:PENDING', 'LISTING:PENDING', 'REVIEW:PENDING']);
    expect(pendingSteps('TESTFLIGHT')).toEqual([]);
  });
});

describe('trackedStep', () => {
  it('records a step on a push from before steps were kept, leaving the others not done', async () => {
    const entry = { steps: [] } as unknown as IAppBuildAppStoreRelease;
    await expect(trackedStep(build, 0, entry, 'BUILD', async () => 'attached')).resolves.toBe('attached');
    expect(written()).toEqual([
      { key: 'VERSION', status: 'PENDING', detail: '' },
      { key: 'BUILD', status: 'DONE', detail: '' },
      { key: 'LISTING', status: 'PENDING', detail: '' },
      { key: 'REVIEW', status: 'PENDING', detail: '' },
    ]);
  });

  it('keeps what a failure that is not an Error said, and passes it on', async () => {
    const entry = { steps: pendingSteps('APP_STORE') } as unknown as IAppBuildAppStoreRelease;
    const run = async () => {
      throw 'socket gone';
    };
    await expect(trackedStep(build, 0, entry, 'VERSION', run)).rejects.toBe('socket gone');
    expect(written()[0]).toEqual({ key: 'VERSION', status: 'FAILED', detail: 'socket gone' });
  });
});
