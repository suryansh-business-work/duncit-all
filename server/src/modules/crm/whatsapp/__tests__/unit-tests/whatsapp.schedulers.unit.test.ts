import { startClusterJob } from '@utils/clusterJob';
import { runBroadcastTick, runMessageTick, startWaLeadSchedulers } from '../../whatsapp.broadcast';

jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

/** The two background jobs of the WhatsApp leads, and stopping them. */
describe('the WhatsApp lead schedulers', () => {
  it('run the sender every 10 seconds and the message reader every minute, and stop both', () => {
    const stops = [jest.fn(), jest.fn()];
    const start = startClusterJob as jest.Mock;
    start.mockReturnValueOnce(stops[0]).mockReturnValueOnce(stops[1]);

    const stop = startWaLeadSchedulers();

    expect(start.mock.calls.map(([job]) => [job.operation, job.intervalMs, job.run])).toEqual([
      ['broadcast', 10_000, runBroadcastTick],
      ['messages', 60_000, runMessageTick],
    ]);
    expect(stops[0]).not.toHaveBeenCalled();

    stop();
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(stops[1]).toHaveBeenCalledTimes(1);
  });
});
