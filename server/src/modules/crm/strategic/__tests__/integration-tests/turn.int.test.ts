import { setTimeout as pause } from 'node:timers/promises';
import { logs } from '@observability/log';
import { leadTurn, StrategicTurnModel } from '../../strategic.turn';

beforeAll(() => StrategicTurnModel.createIndexes());
afterEach(() => jest.restoreAllMocks());
const held = (ms: number) => StrategicTurnModel.create({ key: 'crm-lead', expires_at: new Date(Date.now() + ms) });

describe('leadTurn', () => {
  it('runs one piece of work at a time and gives the turn back, also after a failure', async () => {
    const seen: string[] = [];
    const work = (name: string) => async () => {
      seen.push(`${name} starts`);
      await pause(50);
      seen.push(`${name} ends`);
      return name;
    };
    const answers = await Promise.all([leadTurn(work('a')), leadTurn(work('b')), leadTurn(work('c'))]);
    expect(answers).toEqual(['a', 'b', 'c']);
    // Never two starts in a row.
    expect(seen.map((entry) => entry.split(' ')[1])).toEqual(['starts', 'ends', 'starts', 'ends', 'starts', 'ends']);
    await expect(leadTurn(() => Promise.reject(new Error('lead refused')))).rejects.toThrow('lead refused');
    await expect(StrategicTurnModel.countDocuments()).resolves.toBe(0);
  });

  it('takes over a turn whose server died holding it', async () => {
    await held(-1);
    await expect(leadTurn(async () => 'done', 0)).resolves.toBe('done');
  });

  it('gives up with a clear message when the turn never comes', async () => {
    await held(60_000);
    const work = jest.fn();
    await expect(leadTurn(work, 150)).rejects.toMatchObject({ message: 'The CRM is busy with another lead. Try again in a minute.', extensions: { code: 'CONFLICT' } });
    expect(work).not.toHaveBeenCalled();
    await expect(StrategicTurnModel.countDocuments()).resolves.toBe(1);
  });

  it('does not mistake a broken database for a busy turn', async () => {
    jest.spyOn(StrategicTurnModel, 'create').mockRejectedValueOnce(new Error('not primary'));
    await expect(leadTurn(async () => 'done')).rejects.toThrow('not primary');
  });

  it('keeps the answer when the turn could not be given back', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const work = async () => {
      jest.spyOn(StrategicTurnModel, 'deleteOne').mockRejectedValueOnce(new Error('connection lost') as never);
      return 'done';
    };
    await expect(leadTurn(work)).resolves.toBe('done');
    expect(warn).toHaveBeenCalledWith('strategic', 'leadTurn', expect.objectContaining({ msg: expect.stringContaining('runs out by itself') }));
  });
});
