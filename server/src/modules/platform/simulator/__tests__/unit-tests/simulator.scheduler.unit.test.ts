jest.mock('@utils/clusterJob', () => {
  const actual = jest.requireActual<typeof import('@utils/clusterJob')>('@utils/clusterJob');
  return { startClusterJob: jest.fn(actual.startClusterJob) };
});
jest.mock('../../worker/simulatorWorker.client', () => ({ isWorkerConfigured: jest.fn() }));
jest.mock('../../sessions/simulatorPump', () => ({ pumpSessions: jest.fn(), failStuckLaunches: jest.fn() }));
jest.mock('../../recordings/simulatorRecording.service', () => ({ simulatorRecordingService: { poll: jest.fn(), expire: jest.fn() } }));
jest.mock('../../renders/simulatorRender.queue', () => ({ pumpRenders: jest.fn() }));
jest.mock('../../scenarios/simulatorScenario.runner', () => ({ simulatorScenarioRunner: { failOrphans: jest.fn() } }));

import { startClusterJob } from '@utils/clusterJob';
import { simulatorRecordingService } from '../../recordings/simulatorRecording.service';
import { pumpRenders } from '../../renders/simulatorRender.queue';
import { simulatorScenarioRunner } from '../../scenarios/simulatorScenario.runner';
import { failStuckLaunches, pumpSessions } from '../../sessions/simulatorPump';
import { isWorkerConfigured } from '../../worker/simulatorWorker.client';
import { simulatorHousekeeping, simulatorTick, startSimulator } from '../../simulator.scheduler';

const order = (...mocks: unknown[]) => mocks.map((mock) => (mock as jest.Mock).mock.invocationCallOrder[0]);
const ascending = (numbers: number[]) => expect(numbers).toEqual([...numbers].sort((a, b) => a - b));

describe('the tick', () => {
  it('asks nothing of a worker that is not there', async () => {
    jest.mocked(isWorkerConfigured).mockResolvedValue(false);
    await simulatorTick();
    expect(isWorkerConfigured).toHaveBeenCalledWith('browser');
    expect(pumpSessions).not.toHaveBeenCalled();
    expect(simulatorRecordingService.poll).not.toHaveBeenCalled();
  });

  it('reads the browsers, then the recordings being made in them', async () => {
    jest.mocked(isWorkerConfigured).mockResolvedValue(true);
    await simulatorTick();
    expect(pumpSessions).toHaveBeenCalledTimes(1);
    expect(simulatorRecordingService.poll).toHaveBeenCalledTimes(1);
    ascending(order(pumpSessions, simulatorRecordingService.poll));
  });
});

describe('housekeeping', () => {
  it('ends what a restart left behind, worker or no worker', async () => {
    await simulatorHousekeeping();
    expect(isWorkerConfigured).not.toHaveBeenCalled();
    expect(failStuckLaunches).toHaveBeenCalledTimes(1);
    expect(simulatorScenarioRunner.failOrphans).toHaveBeenCalledTimes(1);
    expect(simulatorRecordingService.expire).toHaveBeenCalledTimes(1);
  });
});

describe('starting', () => {
  it('runs each job on its own clock, and stops all of them', () => {
    const stops = [jest.fn(), jest.fn(), jest.fn()];
    stops.forEach((stop) => jest.mocked(startClusterJob).mockReturnValueOnce(stop));
    const stop = startSimulator();
    const jobs = jest.mocked(startClusterJob).mock.calls.map(([job]) => job);
    expect(jobs.map((job) => [job.component, job.operation, job.intervalMs, job.run])).toEqual([
      ['simulator', 'tick', 3_000, simulatorTick],
      ['simulator', 'renders', 3_000, pumpRenders],
      ['simulator', 'housekeeping', 600_000, simulatorHousekeeping],
    ]);
    expect(stops.every((each) => each.mock.calls.length === 0)).toBe(true);
    stop();
    expect(stops.every((each) => each.mock.calls.length === 1)).toBe(true);
  });

  it('does nothing under test: no timer, no work', () => {
    const timers = [jest.spyOn(global, 'setTimeout'), jest.spyOn(global, 'setInterval')];
    startSimulator()();
    expect(timers.map((timer) => timer.mock.calls.length)).toEqual([0, 0]);
    expect(pumpSessions).not.toHaveBeenCalled();
    expect(pumpRenders).not.toHaveBeenCalled();
    timers.forEach((timer) => timer.mockRestore());
  });
});
