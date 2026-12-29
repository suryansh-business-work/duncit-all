/** Storage, backups, their schedule and copies, with real rows in MongoDB and a container of PostgreSQL in memory. */
import { logs } from '@observability/log';
import { docker } from '../fakeDocker';
import { lastJob } from '../../postgresAdmin.jobs';
import { PostgresBackupSettingsModel, PostgresJobModel } from '../../postgresAdmin.model';
import { postgresAdminService as service } from '../../postgresAdmin.service';

jest.mock('node:child_process', () => ({ ...jest.requireActual('node:child_process'), execFile: (...args: Parameters<typeof import('../fakeDocker').execFile>) => jest.requireActual('../fakeDocker').execFile(...args) }));

const NIGHTLY = ['finance_test-20261227T204500Z.dump', 'finance_test-20261228T204500Z.dump'];
const BY_HAND = 'finance_test-20261201T100000Z-manual.dump';
const saved = { ...process.env };

beforeEach(async () => {
  process.env.POSTGRES_URL = 'postgres://app:x@the-database:5432/finance_test';
  process.env.POSTGRES_MIGRATE_URL = 'postgres://owner:x@the-database:5432/finance_test';
  docker.reset();
  [...NIGHTLY, BY_HAND].forEach((name, index) => docker.files.set(name, 100 + index));
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await PostgresJobModel.init();
});
afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...saved };
});

async function done() {
  for (let i = 0; i < 300; i += 1) {
    const job = await service.job();
    if (job && job.status !== 'RUNNING') return job;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('never done');
}
const names = async () => (await service.backups()).rows.map(({ name }) => name);

describe('where there is no PostgreSQL', () => {
  beforeEach(() => delete process.env.POSTGRES_URL);

  it('says so on the page, and refuses the rest', async () => {
    expect(await service.storage()).toMatchObject({ available: false, database: null, databaseBytes: 0 });
    await expect(service.backups()).rejects.toThrow('no PostgreSQL database yet');
    await expect(service.runBackup('ops')).rejects.toThrow('no PostgreSQL database yet');
    expect([await service.runIfDue(), docker.ran]).toEqual([null, []]);
  });
});

describe('what is there', () => {
  it('adds up the room it takes', async () => {
    docker.copies.set('copy_a', null);
    expect(await service.storage()).toEqual({
      available: true, database: 'finance_test', version: '19.0', databaseBytes: 4000, backupsBytes: 303, copiesBytes: 5000, diskFreeBytes: 1_000_000, diskTotalBytes: 2_000_000,
    });
    // In the container the connection string names, and never through a shell.
    expect(docker.ran.every(([file, exec, container]) => file === 'docker' && exec === 'exec' && container === 'the-database')).toBe(true);
  });

  it('lists the backups newest first, without what is no backup', async () => {
    docker.files.set('notes.dump', 5);
    docker.files.set('finance_test-20261229T204500Z.dump.partial', 5);
    expect(await names()).toEqual([...NIGHTLY].reverse().concat(BY_HAND));
    const page = await service.backups({ filters: [{ field: 'trigger', op: 'eq', value: 'MANUAL' }] });
    expect(page).toMatchObject({ total: 1, rows: [{ name: BY_HAND, database: 'finance_test', trigger: 'MANUAL', sizeBytes: 102, takenAt: '2026-12-01T10:00:00.000Z' }] });
  });

  it('is an empty list where there is none', async () => {
    docker.files.clear();
    expect(await service.backups()).toMatchObject({ total: 0, rows: [] });
  });

  it('lists the tables, largest first', async () => {
    expect((await service.tables()).rows.map(({ name }) => name)).toEqual(['restricted.source_document', 'finance.payment']);
  });

  it('gives a plain answer when the container does not', async () => {
    docker.broken.set('find', 'no such container');
    await expect(service.backups()).rejects.toThrow('cannot be reached right now');
    expect(logs.server.error).toHaveBeenCalled();
  });
});

describe('a backup', () => {
  it('is made in the background, checked, and deletes nothing', async () => {
    let open = () => undefined as void;
    docker.gate = new Promise((resolve) => (open = resolve));
    const started = await service.runBackup('ops@example.com');
    expect(started).toMatchObject({ kind: 'BACKUP', status: 'RUNNING', startedBy: 'ops@example.com', source: null, finishedAt: null });
    expect(started.target).toMatch(/^finance_test-\d{8}T\d{6}Z-manual\.dump$/);
    expect(await names()).not.toContain(started.target);
    await expect(service.runBackup('other')).rejects.toThrow('already being made');
    open();
    expect(await done()).toMatchObject({ status: 'SUCCEEDED', error: null, finishedAt: expect.any(String) });
    expect(docker.ran.some((command) => command.includes('--list'))).toBe(true);
    expect([...docker.files.keys()].sort()).toEqual([...NIGHTLY, BY_HAND, started.target].sort());
  });

  it('leaves nothing behind when it fails, and says why', async () => {
    docker.broken.set('pg_restore', 'the archive is damaged\n');
    await service.runBackup('ops');
    expect(await done()).toMatchObject({ status: 'FAILED', error: 'the archive is damaged' });
    expect(docker.files.size).toBe(3);
  });

  it('says why also when the rest cannot be removed', async () => {
    docker.broken.set('pg_dump', '');
    docker.broken.set('rm', 'read only');
    await service.runBackup('ops');
    expect(await done()).toMatchObject({ status: 'FAILED', error: 'Command failed' });
    expect(logs.server.warn).toHaveBeenCalledWith('postgresAdmin', 'remove partial backup', expect.anything());
  });

  it('is not begun on a disk that is nearly full', async () => {
    docker.free = 7999;
    await expect(service.runBackup('ops')).rejects.toThrow('nearly full');
    expect(await service.job()).toBeNull();
  });

  it('is deleted by its name, and only a backup is', async () => {
    expect(await service.deleteBackup(BY_HAND)).toMatchObject({ name: BY_HAND });
    expect(await names()).not.toContain(BY_HAND);
    await expect(service.deleteBackup(BY_HAND)).rejects.toThrow('not there any more');
    await expect(service.deleteBackup('../../etc/passwd')).rejects.toThrow('not the name of a backup');
  });
});

describe('the work', () => {
  const old = new Date(Date.now() - 10 * 60_000);

  it('that a restart cut off has failed, and new work may begin', async () => {
    await PostgresJobModel.create({ kind: 'BACKUP', target: 'x', started_at: old, heartbeat_at: old });
    expect(await service.job()).toMatchObject({ status: 'FAILED', error: expect.stringContaining('restarted') });
    await service.runBackup('ops');
    expect((await done()).status).toBe('SUCCEEDED');
  });

  it('keeps saying that it goes on', async () => {
    let open = () => undefined as void;
    docker.gate = new Promise((resolve) => (open = resolve));
    const beat = jest.spyOn(globalThis, 'setInterval').mockImplementationOnce(((tick: () => void) => {
      tick();
      return Object.assign(setTimeout(() => undefined, 0), {});
    }) as never);
    await service.runBackup('ops');
    expect(beat).toHaveBeenCalledWith(expect.any(Function), 20_000);
    expect((await lastJob())!.heartbeat_at.getTime()).toBeGreaterThanOrEqual((await lastJob())!.started_at.getTime());
    open();
    await done();
  });

  it('is logged when MongoDB cannot write down how it goes or ends', async () => {
    jest.spyOn(globalThis, 'setInterval').mockImplementationOnce(((tick: () => void) => {
      tick();
      return Object.assign(setTimeout(() => undefined, 0), {});
    }) as never);
    jest.spyOn(PostgresJobModel, 'updateOne').mockReturnValue({ exec: () => Promise.reject(new Error('no MongoDB')) } as never);
    await service.runBackup('ops');
    for (let i = 0; i < 100 && (logs.server.error as jest.Mock).mock.calls.length < 2; i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    expect(logs.server.warn).toHaveBeenCalledWith('postgresAdmin', 'heartbeat', expect.anything());
    expect(logs.server.error).toHaveBeenCalledWith('postgresAdmin', 'finish', expect.anything());
  });

  it('does not take another failure for work that goes on', async () => {
    jest.spyOn(PostgresJobModel, 'create').mockRejectedValue(new Error('no MongoDB') as never);
    await expect(service.runBackup('ops')).rejects.toThrow('no MongoDB');
  });
});

describe('the schedule', () => {
  const input = { enabled: true, frequency: 'DAILY' as const, timeOfDay: '02:15', weekday: 0, keepLast: 2 };

  it('starts as what the server did before: every night, fourteen kept', async () => {
    expect(await service.settings()).toMatchObject({ enabled: true, frequency: 'DAILY', timeOfDay: '02:15', keepLast: 14, lastRunAt: null, nextRunAt: expect.any(String) });
  });

  it('is saved, and says when it runs next', async () => {
    expect(await service.saveSettings({ ...input, enabled: false, frequency: 'WEEKLY', weekday: 3 })).toMatchObject({ enabled: false, frequency: 'WEEKLY', weekday: 3, keepLast: 2, nextRunAt: null });
  });

  it.each([
    [{ timeOfDay: '26:00' }, 'HH:mm'],
    [{ weekday: 7 }, 'weekday'],
    [{ keepLast: 0 }, 'at least 1'],
    [{ keepLast: 91 }, 'at most 90'],
  ])('refuses %j', async (wrong, message) => {
    await expect(service.saveSettings({ ...input, ...wrong })).rejects.toThrow(message);
  });

  it('takes a backup when one is owed, once, and keeps only the newest of its own', async () => {
    await service.saveSettings(input);
    const now = new Date();
    const started = await service.runIfDue(now);
    expect(started).toMatchObject({ kind: 'BACKUP', startedBy: null });
    expect((await done()).status).toBe('SUCCEEDED');
    expect((await names()).sort()).toEqual([NIGHTLY[1], BY_HAND, started!.target].sort());
    expect(await service.runIfDue(now)).toBeNull();
    expect((await service.settings()).lastRunAt).toBe(now.toISOString());
  });

  it('deletes nothing while there are not too many', async () => {
    await service.saveSettings({ ...input, keepLast: 9 });
    await service.runIfDue();
    await done();
    expect(docker.files.size).toBe(4);
  });

  it('waits for work that goes on, and is not done with it', async () => {
    await PostgresJobModel.create({ kind: 'CLONE', target: 'copy_x', started_at: new Date(), heartbeat_at: new Date() });
    expect(await service.runIfDue()).toBeNull();
    expect((await PostgresBackupSettingsModel.findOne().lean())!.last_run_at).toBeNull();
  });
});

describe('a copy', () => {
  it('is made of the live database, which is only read', async () => {
    expect(await service.clone({ name: 'try_1' }, 'ops')).toMatchObject({ kind: 'CLONE', target: 'copy_try_1', source: null });
    expect((await done()).status).toBe('SUCCEEDED');
    const { rows } = await service.copies();
    expect(rows).toEqual([{ name: 'copy_try_1', sizeBytes: 5000, madeFrom: expect.stringMatching(/^finance_test at 2/) }]);
    expect(docker.files.size).toBe(3);
    const statements = docker.ran.map((command) => command.at(-1)!);
    expect(statements).toContain('REVOKE ALL ON DATABASE copy_try_1 FROM PUBLIC');
    expect(docker.ran.filter((command) => command.includes('-d') && command.includes('pg_restore')).every((command) => command.includes('copy_try_1'))).toBe(true);
    await expect(service.clone({ name: 'try_1' }, 'ops')).rejects.toThrow('already is a copy');
  });

  it('is made of a backup, which stays', async () => {
    await service.clone({ name: 'copy_old', backup: BY_HAND }, 'ops');
    expect(await done()).toMatchObject({ status: 'SUCCEEDED', source: BY_HAND });
    expect(docker.copies.get('copy_old')).toContain(BY_HAND);
    expect(docker.files.has(BY_HAND)).toBe(true);
    expect(docker.ran.some((command) => command.includes('pg_dump'))).toBe(false);
  });

  it('that fails is not left half full', async () => {
    docker.broken.set('pg_restore', 'cannot be restored');
    await service.clone({ name: 'bad', backup: BY_HAND }, 'ops');
    expect(await done()).toMatchObject({ status: 'FAILED', error: 'cannot be restored' });
    expect(docker.copies.size).toBe(0);
  });

  it.each(['Try', 'a b', 'x;DROP', '_x', '', 'a'.repeat(41)])('is not called %j', async (name) => {
    await expect(service.clone({ name }, 'ops')).rejects.toThrow('small letters');
  });

  it('is deleted, but never another database', async () => {
    docker.copies.set('copy_a', 'x');
    expect(await service.deleteCopy('copy_a')).toEqual({ name: 'copy_a', sizeBytes: 5000, madeFrom: 'x' });
    expect(docker.copies.size).toBe(0);
    docker.ran = [];
    await expect(service.deleteCopy('finance_test')).rejects.toThrow('not there any more');
    expect(docker.ran.some((command) => command.at(-1)!.startsWith('DROP'))).toBe(false);
  });

  it('is not deleted while it is being made', async () => {
    docker.copies.set('copy_a', null);
    docker.copies.set('copy_b', null);
    await PostgresJobModel.create({ kind: 'CLONE', target: 'copy_a', started_at: new Date(), heartbeat_at: new Date() });
    await expect(service.deleteCopy('a')).rejects.toThrow('still being made');
    expect(await service.deleteCopy('b')).toMatchObject({ name: 'copy_b' });
  });
});
