import { operations } from '../helpers/quiet.ts';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionManager } from '../../src/browser/manager.ts';
import type { BrowserSession } from '../../src/browser/session.ts';
import type { RecordingSpec } from '../../src/recording/recorder.ts';
import { guardAnswered, startManager, type TestManager } from '../helpers/sessions.ts';
import { SESSION_ID, specOf } from '../helpers/spec.ts';

const SECOND = '2'.repeat(24);
const THIRD = '3'.repeat(24);
const HOUR = 60 * 60 * 1000;

const recording: RecordingSpec = { id: 'c'.repeat(24), width: 1080, height: 1920, fps: 30, crf: 21, max_ms: 60_000 };

/** A session that is open, guarded, and has painted something. */
async function ready({ manager, browsers }: TestManager, id = SESSION_ID): Promise<BrowserSession> {
  const session = await manager.open(specOf({ id }));
  await guardAnswered(session);
  browsers.at(-1)?.page.paint('frame');
  return session;
}

const text = (words: string): Readable => Readable.from([Buffer.from(words)]);

afterEach(() => {
  vi.useRealTimers();
});

describe('opening', () => {
  it('opens a session and finds it again', async () => {
    const { manager } = await startManager();
    const session = await manager.open(specOf());
    expect(manager.get(SESSION_ID)).toBe(session);
    expect(manager.list()).toEqual([session]);
    expect(manager.count).toBe(1);
    expect(operations()).toContain('session.open');
  });

  it('refuses the same session twice, whether it is open or still opening', async () => {
    const { manager } = await startManager();
    const first = manager.open(specOf());
    await expect(manager.open(specOf())).rejects.toMatchObject({ code: 'SESSION_EXISTS', status: 409 });
    await first;
    await expect(manager.open(specOf())).rejects.toMatchObject({ code: 'SESSION_EXISTS' });
    expect(manager.count).toBe(1);
  });

  it('refuses one more than it may hold, counting those still opening', async () => {
    const { manager } = await startManager(2);
    const opening = [manager.open(specOf()), manager.open(specOf({ id: SECOND }))];
    expect(manager.count).toBe(2);
    await expect(manager.open(specOf({ id: THIRD }))).rejects.toMatchObject({ code: 'AT_CAPACITY', status: 429 });
    await Promise.all(opening);
    await manager.close(SECOND, 'REQUESTED');
    await expect(manager.open(specOf({ id: THIRD }))).resolves.toMatchObject({ id: THIRD });
  });

  it('gives the place back when a browser does not start', async () => {
    const open = vi.fn().mockRejectedValueOnce(new Error('no browser')).mockResolvedValueOnce({ id: SESSION_ID });
    const { tools, workDir } = await startManager();
    const manager = new SessionManager({ maxSessions: 1, allowPrivateNetwork: false, workDir, tools, launch: vi.fn(), open });
    await expect(manager.open(specOf())).rejects.toThrow('no browser');
    expect(manager.count).toBe(0);
    await expect(manager.open(specOf())).resolves.toEqual({ id: SESSION_ID });
  });

  it('knows only the sessions it opened', async () => {
    const { manager } = await startManager();
    expect(() => manager.get(SESSION_ID)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }));
    await expect(manager.close(SESSION_ID, 'REQUESTED')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('closing', () => {
  it('closes the browser, and finishes what was being recorded first', async () => {
    const held = await startManager();
    const session = await ready(held);
    await held.manager.record(SESSION_ID, recording);
    await vi.waitFor(() => expect(held.tools.at(0).frames.length).toBeGreaterThan(0));
    await held.manager.close(SESSION_ID, 'USER_CLOSED');
    expect(held.browsers[0]?.close).toHaveBeenCalledOnce();
    expect(held.manager.recording(recording.id).info()).toMatchObject({ state: 'READY' });
    const types = session.events.after(0, 100).map((event) => event.type);
    expect(types.indexOf('READY')).toBeLessThan(types.indexOf('CLOSED'));
    expect(held.manager.count).toBe(0);
  });

  it('finishes a recording that was paused, too', async () => {
    const held = await startManager();
    await ready(held);
    await held.manager.record(SESSION_ID, recording);
    await vi.waitFor(() => expect(held.tools.at(0).frames.length).toBeGreaterThan(0));
    await held.manager.recording(recording.id).pause();
    await held.manager.close(SESSION_ID, 'USER_CLOSED');
    expect(held.manager.recording(recording.id).info().state).toBe('READY');
  });

  it('closes every session when the worker stops', async () => {
    const held = await startManager();
    await ready(held);
    await ready(held, SECOND);
    await held.manager.shutdown();
    expect(held.manager.list()).toEqual([]);
    for (const browser of held.browsers) expect(browser.close).toHaveBeenCalledOnce();
  });
});

describe('recording', () => {
  it('refuses a second recording of a session that is being recorded or paused, and allows one after it ended', async () => {
    const held = await startManager();
    await ready(held);
    await expect(held.manager.record(SESSION_ID, recording)).resolves.toMatchObject({ state: 'RECORDING' });
    const other = { ...recording, id: 'd'.repeat(24) };
    await expect(held.manager.record(SESSION_ID, other)).rejects.toMatchObject({ code: 'ALREADY_RECORDING', status: 409 });
    await held.manager.recording(recording.id).pause();
    await expect(held.manager.record(SESSION_ID, other)).rejects.toMatchObject({ code: 'ALREADY_RECORDING' });
    await held.manager.recording(recording.id).stop();
    await expect(held.manager.record(SESSION_ID, other)).resolves.toMatchObject({ id: other.id });
  });

  it('starts one recorder when it is asked twice at the same moment', async () => {
    const held = await startManager();
    await ready(held);
    const answers = await Promise.allSettled([held.manager.record(SESSION_ID, recording), held.manager.record(SESSION_ID, { ...recording, id: 'd'.repeat(24) })]);
    expect(answers.map((answer) => answer.status)).toEqual(['fulfilled', 'rejected']);
    expect(answers[1]).toMatchObject({ reason: { code: 'ALREADY_RECORDING' } });
    expect(held.tools.segments).toHaveLength(1);
  });

  it('refuses to use an id twice', async () => {
    const held = await startManager();
    await ready(held);
    await ready(held, SECOND);
    await held.manager.record(SESSION_ID, recording);
    await expect(held.manager.record(SECOND, recording)).rejects.toMatchObject({ code: 'RECORDING_EXISTS', status: 409 });
  });

  it('keeps nothing of a recording that could not start, and lets it be tried again', async () => {
    const held = await startManager();
    await held.manager.open(specOf());
    await guardAnswered(held.manager.get(SESSION_ID));
    await expect(held.manager.record(SESSION_ID, recording)).rejects.toMatchObject({ code: 'PRIVACY_GUARD' });
    expect(() => held.manager.recording(recording.id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    held.browsers[0]?.page.paint('frame');
    await expect(held.manager.record(SESSION_ID, recording)).resolves.toMatchObject({ state: 'RECORDING' });
  });

  it('drops a recording with its files', async () => {
    const held = await startManager();
    await ready(held);
    await held.manager.record(SESSION_ID, recording);
    const dir = path.join(held.workDir, 'recordings', recording.id);
    expect(existsSync(dir)).toBe(true);
    await held.manager.dropRecording(recording.id);
    expect(existsSync(dir)).toBe(false);
    await expect(held.manager.dropRecording(recording.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('files for an upload', () => {
  it('are spooled under the worker’s own name for them, and only for their session', async () => {
    const held = await startManager();
    await ready(held);
    await ready(held, SECOND);
    const id = await held.manager.addFile(SESSION_ID, 'My photo (1).jpg', text('picture'));
    const file = held.manager.fileOf(SESSION_ID, id);
    expect(file).toBe(path.join(held.workDir, 'files', SESSION_ID, id, 'My photo (1).jpg'));
    expect(await readFile(file, 'utf8')).toBe('picture');
    expect(() => held.manager.fileOf(SECOND, id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() => held.manager.fileOf(SESSION_ID, 'another')).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
  });

  it.each(['../up.txt', 'a/b.txt', 'a\\b.txt', '.bashrc', '', 'x'.repeat(121), 'semi;colon'])('are refused when they are called %j', async (name) => {
    const held = await startManager();
    await ready(held);
    await expect(held.manager.addFile(SESSION_ID, name, text('x'))).rejects.toMatchObject({ code: 'INVALID_FILE_NAME' });
    expect(existsSync(path.join(held.workDir, 'files'))).toBe(false);
  });

  it('are refused over 50 MB and accepted at exactly that', async () => {
    const held = await startManager();
    await ready(held);
    const chunk = Buffer.alloc(1024 * 1024);
    const of = (count: number): Readable => Readable.from(Array.from({ length: count }, () => chunk));
    await expect(held.manager.addFile(SESSION_ID, 'big.bin', of(51))).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 413 });
    await expect(held.manager.addFile(SESSION_ID, 'fits.bin', of(50))).resolves.toMatch(/^[a-f0-9-]{36}$/);
  });

  it('are refused for a session that is not open', async () => {
    const { manager } = await startManager();
    await expect(manager.addFile(SESSION_ID, 'a.txt', text('x'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('go when their session closes, and nobody else’s do', async () => {
    const held = await startManager();
    await ready(held);
    await ready(held, SECOND);
    const mine = await held.manager.addFile(SESSION_ID, 'a.txt', text('x'));
    const theirs = await held.manager.addFile(SECOND, 'b.txt', text('y'));
    await held.manager.close(SESSION_ID, 'REQUESTED');
    expect(() => held.manager.fileOf(SESSION_ID, mine)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(await readdir(path.join(held.workDir, 'files'))).toEqual([SECOND]);
    expect(await readFile(held.manager.fileOf(SECOND, theirs), 'utf8')).toBe('y');
  });
});

describe('sweeping', () => {
  const reasonOf = (session: BrowserSession): unknown => session.events.after(0, 100).find((event) => event.type === 'CLOSED')?.data.reason;

  it('leaves a session that is in use', async () => {
    const held = await startManager();
    const session = await ready(held);
    await held.manager.sweep();
    expect(held.manager.list()).toEqual([session]);
  });

  it('closes one that sat idle past its limit, and not a moment sooner', async () => {
    const held = await startManager();
    const session = await ready(held);
    await held.manager.sweep(session.lastActivityAt + 60_000);
    expect(held.manager.list()).toHaveLength(1);
    await held.manager.sweep(session.lastActivityAt + 60_001);
    expect(held.manager.list()).toEqual([]);
    expect(reasonOf(session)).toBe('IDLE');
  });

  it('closes one that ran past its length, even while it is used', async () => {
    const held = await startManager();
    const session = await ready(held);
    session.lastActivityAt = session.startedAt + 600_001;
    await held.manager.sweep(session.startedAt + 600_001);
    expect(reasonOf(session)).toBe('MAX_DURATION');
  });

  it('closes one whose browser is gone', async () => {
    const held = await startManager();
    const session = await ready(held);
    held.browsers[0]?.crash();
    await held.manager.sweep();
    expect(held.manager.list()).toEqual([]);
    expect(reasonOf(session)).toBe('BROWSER_GONE');
  });

  it('drops a finished recording nobody collected within the hour', async () => {
    const held = await startManager();
    await ready(held);
    await held.manager.record(SESSION_ID, recording);
    await vi.waitFor(() => expect(held.tools.at(0).frames.length).toBeGreaterThan(0));
    await held.manager.recording(recording.id).stop();
    await held.manager.sweep(1_000);
    await held.manager.sweep(1_000 + HOUR);
    expect(held.manager.recording(recording.id).info().state).toBe('READY');
    const quiet = vi.spyOn(held.manager, 'list').mockReturnValue([]);
    await held.manager.sweep(1_001 + HOUR);
    quiet.mockRestore();
    expect(() => held.manager.recording(recording.id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(existsSync(path.join(held.workDir, 'recordings', recording.id))).toBe(false);
  });

  it('drops a recording that failed just the same, and leaves one that is still running', async () => {
    const held = await startManager();
    await ready(held);
    await held.manager.record(SESSION_ID, recording);
    const failed = held.manager.recording(recording.id);
    held.tools.at(0).exitCode = 1;
    await failed.stop();
    expect(failed.info().state).toBe('FAILED');
    const running = { ...recording, id: 'd'.repeat(24) };
    await held.manager.record(SESSION_ID, running);
    vi.spyOn(held.manager, 'list').mockReturnValue([]);
    await held.manager.sweep(1_000);
    await held.manager.sweep(1_001 + HOUR);
    expect(() => held.manager.recording(recording.id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(held.manager.recording(running.id).info().state).toBe('RECORDING');
    vi.mocked(held.manager.list).mockRestore();
  });
});
