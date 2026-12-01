import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { verifyChain } from '../../events/simulatorEvent.chain';
import { SimulatorEventModel, type ISimulatorEvent } from '../../events/simulatorEvent.model';
import { recordActivity, recordSimulatorEvent, type SimulatorEventInput } from '../../events/simulatorEvent.recorder';
import { simulatorEventService } from '../../events/simulatorEvent.service';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { SimulatorSettingsModel } from '../../settings/simulatorSettings.model';
import { clearSimulatorSettings, SETTINGS_KEY, simulatorSettings } from '../../settings/simulatorSettings.store';
import { actor, eventsOf, holding, newId, person, refusal } from '../support/coreFixtures';

const DAY_MS = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  await SimulatorEventModel.init();
}, 60_000);
afterEach(() => {
  clearSimulatorSettings();
  jest.restoreAllMocks();
});

const security = (over: Partial<SimulatorEventInput> = {}): SimulatorEventInput => ({ category: 'SECURITY', type: 'CHANGED', result: 'OK', ...over });
const appendMany = (count: number) => Promise.all(Array.from({ length: count }, (_, index) => recordSimulatorEvent(security({ operation: `op${index}` }))));
const rows = () => SimulatorEventModel.find({ chain_seq: { $type: 'number' } }).sort({ chain_seq: 1 }).lean();
/** Behind Mongoose's back, the way somebody with the database open would. */
const raw = () => SimulatorEventModel.collection;
const setRetention = async (retention: { activity_days: number; security_days: number }) => {
  await SimulatorSettingsModel.updateOne({ key: SETTINGS_KEY }, { $set: { retention } }, { upsert: true });
  clearSimulatorSettings();
};

describe('a line of history', () => {
  it('is kept with everything that says what, who, where and which', async () => {
    const at = new Date('2026-11-30T08:00:00.000Z');
    const who = { id: newId(), kind: 'AI' as const };
    const full: SimulatorEventInput = {
      category: 'SESSION',
      type: 'LAUNCH',
      result: 'FAILED',
      actor: who,
      at,
      operation: 'createSimulatorSession',
      correlation_id: 'corr',
      application_key: 'partners',
      environment: 'STAGING',
      device_name: 'iPhone 15',
      account_id: 'acc',
      session_id: 'ses',
      recording_id: 'rec',
      project_id: 'pro',
      duration_ms: 12.6,
      error_code: 'LAUNCH_FAILED',
      message: 'mail demo@duncit.com',
      data: { password: 'x', step: 2 },
    };
    await recordSimulatorEvent(full);
    const [row] = await eventsOf();
    expect(row).toMatchObject({
      category: 'SESSION',
      type: 'LAUNCH',
      result: 'FAILED',
      actor_id: who.id,
      actor_kind: 'AI',
      at,
      operation: 'createSimulatorSession',
      correlation_id: 'corr',
      application_key: 'partners',
      environment: 'STAGING',
      device_name: 'iPhone 15',
      account_id: 'acc',
      session_id: 'ses',
      recording_id: 'rec',
      project_id: 'pro',
      duration_ms: 13,
      error_code: 'LAUNCH_FAILED',
      message: 'mail [contact]',
      data: { password: '[redacted]', step: 2 },
      chain_seq: null,
      chain_digest: '',
      expires_at: new Date(at.getTime() + 90 * DAY_MS),
    });
  });

  it('is the system when nobody did it, and never took less than no time', async () => {
    await recordSimulatorEvent({ category: 'CONSOLE', type: 'ERROR', result: 'INFO', duration_ms: -5 });
    expect((await eventsOf())[0]).toMatchObject({ actor_id: '', actor_kind: 'SYSTEM', operation: '', message: '', duration_ms: 0, data: {} });
  });

  it('is kept for as long as the settings say, security lines longer', async () => {
    await setRetention({ activity_days: 10, security_days: 400 });
    const at = new Date();
    await recordSimulatorEvent({ category: 'VIDEO', type: 'X', result: 'OK', at });
    await recordSimulatorEvent(security({ at }));
    expect((await eventsOf({ category: 'VIDEO' }))[0].expires_at).toEqual(new Date(at.getTime() + 10 * DAY_MS));
    expect((await eventsOf({ category: 'SECURITY' }))[0].expires_at).toEqual(new Date(at.getTime() + 400 * DAY_MS));
  });

  it('cannot be changed or removed once it is written', async () => {
    await recordSimulatorEvent(security());
    const refused = 'Simulator history is append-only';
    await expect(SimulatorEventModel.updateOne({}, { $set: { type: 'X' } })).rejects.toThrow(refused);
    await expect(SimulatorEventModel.deleteMany({})).rejects.toThrow(refused);
    const doc = await SimulatorEventModel.findOne().orFail();
    doc.type = 'X';
    await expect(doc.save()).rejects.toThrow(refused);
    expect((await eventsOf())[0].type).toBe('CHANGED');
  });

  it('that is only activity never stops the work it describes', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(recordSimulatorEvent({ category: 'SESSION', type: 'LAUNCH', result: 'OK' })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('simulator', 'event', expect.objectContaining({ category: 'SESSION', type: 'LAUNCH' }));
  });

  it('that is a security line must be written', async () => {
    jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('down') as never);
    for (const category of ['SECURITY', 'MCP', 'AUTHENTICATION', 'CREDENTIAL_USAGE'] as const) {
      await expect(recordSimulatorEvent({ category, type: 'X', result: 'OK' })).rejects.toThrow('down');
    }
  });
});

describe('many lines at once', () => {
  const lines: SimulatorEventInput[] = [
    { category: 'CONSOLE', type: 'ERROR', result: 'INFO', message: 'token=abc Bearer abcdefgh12345' },
    { category: 'NETWORK', type: 'BLOCKED', result: 'DENIED', data: { authorization: 'x' } },
  ];

  it('are all kept, cleaned, and outside the chain', async () => {
    await recordActivity(lines);
    const kept = await eventsOf();
    expect(kept.map((row) => [row.category, row.message, row.chain_seq])).toEqual(
      expect.arrayContaining([['CONSOLE', 'token=abc [redacted]', null], ['NETWORK', '', null]])
    );
    expect(kept.find((row) => row.category === 'NETWORK')?.data).toEqual({ authorization: '[redacted]' });
    expect(await verifyChain()).toMatchObject({ ok: true, checked: 0 });
  });

  it('are nothing to write when there are none', async () => {
    const insert = jest.spyOn(SimulatorEventModel, 'insertMany');
    await recordActivity([]);
    expect(insert).not.toHaveBeenCalled();
  });

  it('that cannot be written are noted, not thrown', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    jest.spyOn(SimulatorEventModel, 'insertMany').mockRejectedValue(new Error('down') as never);
    await expect(recordActivity(lines)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith('simulator', 'activity', expect.objectContaining({ count: 2 }));
  });
});

describe('the chain', () => {
  it('links every line to the one before it', async () => {
    await recordSimulatorEvent(security());
    await recordSimulatorEvent(security({ category: 'MCP' }));
    await recordSimulatorEvent(security({ category: 'AUTHENTICATION' }));
    const chain = await rows();
    expect(chain.map((row) => row.chain_seq)).toEqual([1, 2, 3]);
    expect(chain[0].chain_prev).toBe('');
    expect(chain[1].chain_prev).toBe(chain[0].chain_digest);
    expect(chain[2].chain_prev).toBe(chain[1].chain_digest);
    expect(await verifyChain()).toEqual({ ok: true, checked: 3, first_seq: 1, last_seq: 3, broken_at: 0 });
  });

  it('is nothing, and sound, before there is a line', async () => {
    expect(await verifyChain()).toEqual({ ok: true, checked: 0, first_seq: 0, last_seq: 0, broken_at: 0 });
  });

  it('holds when many lines are written at the same moment, in the order they were asked for', async () => {
    await simulatorSettings();
    await appendMany(20);
    const chain = await rows();
    expect(chain.map((row) => row.operation)).toEqual(Array.from({ length: 20 }, (_, index) => `op${index}`));
    expect(await verifyChain()).toMatchObject({ ok: true, checked: 20, last_seq: 20 });
  });

  it('waits its turn behind another process that took the same place', async () => {
    await appendMany(1);
    const create = SimulatorEventModel.create.bind(SimulatorEventModel) as (row: Partial<ISimulatorEvent>) => Promise<unknown>;
    const spy = jest.spyOn(SimulatorEventModel, 'create').mockImplementationOnce((async (row: Partial<ISimulatorEvent>) => {
      await raw().insertOne({ ...row, _id: new Types.ObjectId(), operation: 'other process' } as never);
      return create(row);
    }) as never);
    await recordSimulatorEvent(security({ operation: 'mine' }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect((await rows()).map((row) => [row.chain_seq, row.operation])).toEqual([[1, 'op0'], [2, 'other process'], [3, 'mine']]);
  });

  it('gives up after five places were taken, and the next line is still written', async () => {
    const taken = jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue({ code: 11000 } as never);
    await expect(recordSimulatorEvent(security())).rejects.toEqual({ code: 11000 });
    expect(taken).toHaveBeenCalledTimes(5);
    taken.mockRestore();
    await recordSimulatorEvent(security());
    expect(await verifyChain()).toMatchObject({ ok: true, checked: 1 });
  });

  it('does not try again after any other failure', async () => {
    const down = jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(recordSimulatorEvent(security())).rejects.toThrow('down');
    expect(down).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['what happened', { result: 'DENIED' }],
    ['who did it', { actor_id: newId() }],
    ['when', { at: new Date(0) }],
    ['its details', { data: { subject: 'somebody else' } }],
  ])('shows a line in which %s was changed', async (_what, change) => {
    await appendMany(4);
    await raw().updateOne({ chain_seq: 3 }, { $set: change });
    expect(await verifyChain()).toEqual({ ok: false, checked: 2, first_seq: 1, last_seq: 2, broken_at: 3 });
  });

  it('shows a line changed together with its own digest, at the line after it', async () => {
    await appendMany(3);
    await raw().updateOne({ chain_seq: 2 }, { $set: { chain_digest: 'f'.repeat(64) } });
    expect(await verifyChain()).toMatchObject({ ok: false, broken_at: 2 });
    const [first, , third] = await rows();
    await raw().updateOne({ chain_seq: 3 }, { $set: { chain_prev: first.chain_digest } });
    expect(await verifyChain()).toMatchObject({ ok: false });
    expect(third.chain_prev).not.toBe(first.chain_digest);
  });

  it('shows where a line was removed', async () => {
    await appendMany(4);
    await raw().deleteOne({ chain_seq: 2 });
    expect(await verifyChain()).toMatchObject({ ok: false, checked: 1, broken_at: 3 });
  });

  it('shows a removal hidden by numbering the rest again', async () => {
    await appendMany(4);
    await raw().deleteOne({ chain_seq: 2 });
    await raw().updateOne({ chain_seq: 3 }, { $set: { chain_seq: 2 } });
    expect(await verifyChain()).toMatchObject({ ok: false, broken_at: 2 });
  });

  it('shows a line slipped in between', async () => {
    await appendMany(3);
    const [, second] = await rows();
    await raw().insertOne({ ...second, _id: new Types.ObjectId(), chain_seq: 2.5 } as never);
    expect(await verifyChain()).toMatchObject({ ok: false, checked: 2, broken_at: 2.5 });
  });

  it('starts at the oldest line retention has left', async () => {
    await appendMany(5);
    await raw().deleteMany({ chain_seq: { $lte: 2 } });
    expect(await verifyChain()).toEqual({ ok: true, checked: 3, first_seq: 3, last_seq: 5, broken_at: 0 });
    await recordSimulatorEvent(security());
    expect(await verifyChain()).toMatchObject({ ok: true, last_seq: 6 });
  });

  it('never ends a line before the one it follows, so shorter retention makes no hole', async () => {
    await setRetention({ activity_days: 30, security_days: 365 });
    await recordSimulatorEvent(security());
    await setRetention({ activity_days: 30, security_days: 90 });
    await recordSimulatorEvent(security());
    await setRetention({ activity_days: 30, security_days: 730 });
    await recordSimulatorEvent(security());
    const [first, second, third] = await rows();
    expect(second.expires_at).toEqual(first.expires_at);
    expect(third.expires_at.getTime()).toBeGreaterThan(second.expires_at.getTime());
    expect(await verifyChain()).toMatchObject({ ok: true, checked: 3 });
  });
});

describe('reading the history', () => {
  const me = holding(['simulator.logs.view']);
  const other = newId();

  const seed = async () => {
    await recordSimulatorEvent({ category: 'SESSION', type: 'MINE', result: 'OK', actor: { id: me.id, kind: 'HUMAN' } });
    await recordSimulatorEvent({ category: 'CONSOLE', type: 'THEIRS', result: 'OK', actor: { id: other, kind: 'HUMAN' } });
    await recordSimulatorEvent(security({ type: 'MY_SECURITY', actor: { id: me.id, kind: 'HUMAN' } }));
    await recordSimulatorEvent(security({ type: 'THEIR_SECURITY', actor: { id: other, kind: 'HUMAN' } }));
  };
  const types = async (category: Parameters<typeof simulatorEventService.table>[0], who = me) =>
    (await simulatorEventService.table(category, null, who)).rows.map((row) => row.type).sort((a, b) => a.localeCompare(b));

  it('is your own activity, without security lines', async () => {
    await seed();
    expect(await types(null)).toEqual(['MINE']);
    expect(await types('SESSION')).toEqual(['MINE']);
    expect(await types('CONSOLE')).toEqual([]);
  });

  it.each(['SECURITY', 'MCP', 'AUTHENTICATION', 'CREDENTIAL_USAGE'] as const)('refuses the %s log without its own permission', async (category) => {
    await expect(simulatorEventService.table(category, null, me)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'SECURITY_LOGS' }));
    await expect(simulatorEventService.csv(category, me)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'SECURITY_LOGS' }));
  });

  it('is everybody’s activity for who runs the simulator, still without security lines', async () => {
    await seed();
    const admin = holding(['simulator.logs.view', 'simulator.settings.manage']);
    expect(await types(null, admin)).toEqual(['MINE', 'THEIRS']);
    await expect(types('SECURITY', admin)).rejects.toEqual(refusal('FORBIDDEN', { reason: 'SECURITY_LOGS' }));
  });

  it('is all of it for who may read security records', async () => {
    await seed();
    const auditor = holding(['simulator.logs.view', 'simulator.logs.security']);
    expect(await types(null, auditor)).toEqual(['MINE', 'MY_SECURITY', 'THEIR_SECURITY', 'THEIRS']);
    expect(await types('SECURITY', auditor)).toEqual(['MY_SECURITY', 'THEIR_SECURITY']);
  });

  it('cannot be widened by a filter', async () => {
    await seed();
    const { rows: found, total } = await simulatorEventService.table(null, { filters: [{ field: 'actor_id', op: 'eq', value: other }, { field: 'category', op: 'eq', value: 'SECURITY' }] }, me);
    expect(found).toEqual([]);
    expect(total).toBe(0);
  });

  it('names who did it, pages, sorts and searches', async () => {
    const asha = await person('Asha');
    await recordSimulatorEvent({ category: 'VIDEO', type: 'A', result: 'OK', actor: { id: asha, kind: 'AI' }, operation: 'first', data: { step: 1 }, duration_ms: 9 });
    await recordSimulatorEvent({ category: 'VIDEO', type: 'B', result: 'OK', operation: 'second' });
    const page = await simulatorEventService.table('VIDEO', { page: 1, page_size: 1, sort_by: 'type', sort_dir: 'asc' }, actor());
    expect(page).toMatchObject({ total: 2, page: 1, page_size: 1 });
    expect(page.rows[0]).toMatchObject({ type: 'A', actor_name: 'Asha', actor_kind: 'AI', data_json: '{"step":1}', duration_ms: 9, chain_seq: null });
    const searched = await simulatorEventService.table('VIDEO', { search: 'second' }, actor());
    expect(searched.rows).toMatchObject([{ type: 'B', actor_name: '', actor_id: '' }]);
  });
});

describe('a session’s timeline', () => {
  const sessionOf = async (owner: string) => {
    const doc = await SimulatorSessionModel.create({
      owner_id: owner,
      started_by: 'HUMAN',
      correlation_id: 'c',
      application_id: newId(),
      application_key: 'partners',
      application_name: 'Partners',
      environment: 'STAGING',
      device_id: newId(),
      device_name: 'iPhone',
      browser: 'CHROMIUM',
      width: 390,
      height: 844,
      scale: 3,
      mode: 'MANUAL',
      control: 'HUMAN',
      last_activity_at: new Date(),
    });
    return String(doc._id);
  };
  const seed = async (session_id: string, owner: string) => {
    const at = (second: number) => new Date(Date.UTC(2026, 10, 30, 8, 0, second));
    await recordSimulatorEvent({ category: 'CONSOLE', type: 'ERROR', result: 'INFO', session_id, at: at(2) });
    await recordSimulatorEvent({ category: 'SESSION', type: 'LAUNCH', result: 'OK', session_id, at: at(1), actor: { id: owner, kind: 'HUMAN' } });
    await recordSimulatorEvent(security({ category: 'AUTHENTICATION', type: 'SIGN_IN', session_id, at: at(3), actor: { id: owner, kind: 'HUMAN' } }));
    await recordSimulatorEvent({ category: 'SESSION', type: 'ELSEWHERE', result: 'OK', session_id: newId(), actor: { id: owner, kind: 'HUMAN' } });
  };
  const types = async (id: string, who: Parameters<typeof simulatorEventService.timeline>[1]) => (await simulatorEventService.timeline(id, who)).map((row) => row.type);

  it('shows its owner what they did and what the browser reported, in order', async () => {
    const me = holding(['simulator.logs.view']);
    const id = await sessionOf(me.id);
    await seed(id, me.id);
    expect(await types(id, me)).toEqual(['LAUNCH', 'ERROR']);
  });

  it('shows somebody else nothing, and an auditor all of it', async () => {
    const owner = newId();
    const id = await sessionOf(owner);
    await seed(id, owner);
    expect(await types(id, holding(['simulator.logs.view']))).toEqual([]);
    expect(await types(id, actor())).toEqual(['LAUNCH', 'ERROR', 'SIGN_IN']);
  });

  it('is empty for what is no session', async () => {
    expect(await types('not-an-id', holding(['simulator.logs.view']))).toEqual([]);
  });
});

describe('an export', () => {
  it('is what the reader may read, safe to open in a spreadsheet, and itself on record', async () => {
    const me = holding(['simulator.logs.view']);
    await recordSimulatorEvent({ category: 'CONSOLE', type: 'ERROR', result: 'INFO', actor: { id: me.id, kind: 'HUMAN' }, operation: '=cmd|\'/c calc\'!A1', message: '+SUM("a")', error_code: '@x' });
    await recordSimulatorEvent({ category: 'CONSOLE', type: 'THEIRS', result: 'INFO', actor: { id: newId(), kind: 'HUMAN' } });
    const [header, ...lines] = (await simulatorEventService.csv(null, me)).split('\n');
    expect(header).toBe('at,category,type,result,actor_kind,actor_name,application_key,environment,device_name,session_id,correlation_id,operation,duration_ms,error_code,message');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`"'=cmd|'/c calc'!A1"`);
    expect(lines[0]).toContain(`"'+SUM(""a"")"`);
    expect(lines[0]).toContain(`"'@x"`);
    expect(await eventsOf({ type: 'LOGS_EXPORTED' })).toMatchObject([{ actor_id: me.id, category: 'SECURITY', data: { rows: 1, log: 'ALL' } }]);
  });

  it('says which log it was of', async () => {
    await simulatorEventService.csv('SECURITY', actor());
    expect((await eventsOf({ type: 'LOGS_EXPORTED' }))[0].data).toEqual({ rows: 0, log: 'SECURITY' });
  });

  it('is not given when it cannot be written down', async () => {
    jest.spyOn(SimulatorEventModel, 'create').mockRejectedValue(new Error('down') as never);
    await expect(simulatorEventService.csv(null, actor())).rejects.toThrow('down');
  });
});

describe('verifying', () => {
  it('answers with the report and writes the check into the history it checked', async () => {
    const auditor = actor();
    await appendMany(2);
    await expect(simulatorEventService.verify(auditor)).resolves.toMatchObject({ ok: true, checked: 2 });
    await raw().updateOne({ chain_seq: 1 }, { $set: { type: 'FORGED' } });
    await expect(simulatorEventService.verify(auditor)).resolves.toMatchObject({ ok: false, broken_at: 1 });
    expect(await eventsOf({ type: 'LOG_VERIFIED' })).toMatchObject([
      { result: 'OK', actor_id: auditor.id, data: { checked: 2, broken_at: 0 } },
      { result: 'FAILED', actor_id: auditor.id, data: { checked: 0, broken_at: 1 } },
    ]);
  });
});
