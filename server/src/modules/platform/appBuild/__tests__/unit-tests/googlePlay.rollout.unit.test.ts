import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { outboundFetch } from '@utils/outboundFetch';
import { changeRollout, releaseBundle, trackReleases, type PlayConfig, type ReleaseExtras } from '../../googlePlay.gateway';

jest.mock('@utils/googleServiceAccount', () => ({ serviceAccountToken: jest.fn(async () => 'access-token') }));
jest.mock('@utils/outboundFetch', () => ({ ...jest.requireActual('@utils/outboundFetch'), outboundFetch: jest.fn() }));

const cfg = { account: { client_email: 'sa@x' }, packageName: 'com.duncit.crm' } as unknown as PlayConfig;
const BYTES = Buffer.from('bundle');
const SHA = createHash('sha256').update(BYTES).digest('hex');

let dir: string;
let aab: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'play-rollout-'));
  aab = path.join(dir, 'app.aab');
  writeFileSync(aab, BYTES);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Google, answering by path: one edit, the bundle already held, and the track as each test sets it. */
function google(releases: unknown, failCommit = false) {
  const sent: { track?: any; discarded: boolean; committed: boolean } = { discarded: false, committed: false };
  (outboundFetch as jest.Mock).mockImplementation(async (_service: string, url: string, init: RequestInit = {}) => {
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
    if (url.endsWith(':commit')) {
      if (failCommit) return { ok: false, status: 403, json: async () => ({ error: { message: 'not allowed' } }) };
      sent.committed = true;
      return ok({});
    }
    if (init.method === 'DELETE') {
      sent.discarded = true;
      return ok({});
    }
    if (url.endsWith('/bundles')) return ok({ bundles: [{ versionCode: 45, sha256: SHA }] });
    if (url.includes('/tracks/')) {
      if (init.method !== 'PUT') return ok({ releases });
      sent.track = JSON.parse(String(init.body));
      return ok({});
    }
    return ok({ id: 'edit-1' });
  });
  return sent;
}
const release = (extras: ReleaseExtras) => releaseBundle(cfg, aab, 'production', 'v1.0.0', extras);

describe('how a release stands on its track', () => {
  it('is everyone, unless told otherwise', async () => {
    const sent = google([]);
    await expect(release({})).resolves.toBe(45);
    expect(sent.track).toEqual({ track: 'production', releases: [{ name: 'v1.0.0', versionCodes: ['45'], status: 'completed' }] });
    expect(sent.committed).toBe(true);
  });

  it('starts as a staged rollout at the share asked for, and takes a full share as everyone', async () => {
    let sent = google([]);
    await release({ userFraction: 0.2, releaseNotes: [{ language: 'en-US', text: 'Fixes' }] });
    expect(sent.track.releases[0]).toEqual({ name: 'v1.0.0', versionCodes: ['45'], status: 'inProgress', userFraction: 0.2, releaseNotes: [{ language: 'en-US', text: 'Fixes' }] });
    sent = google([]);
    await release({ userFraction: 1 });
    expect(sent.track.releases[0].status).toBe('completed');
  });

  it('is a draft the first time, when the console must roll it out — and goes out by itself after that', async () => {
    const onDraft = jest.fn();
    let sent = google([]);
    await release({ draftWhenFirst: true, onDraft });
    expect(sent.track.releases[0].status).toBe('draft');
    expect(onDraft).toHaveBeenCalledTimes(1);
    sent = google([{ versionCodes: ['44'], status: 'completed' }]);
    await release({ draftWhenFirst: true, onDraft });
    expect(sent.track.releases[0].status).toBe('completed');
    expect(onDraft).toHaveBeenCalledTimes(1);
    sent = google([]);
    await release({ draftWhenFirst: true });
    expect(sent.track.releases[0].status).toBe('draft');
  });

  it('reads a track nothing was ever released to as empty', async () => {
    google(undefined);
    await expect(trackReleases('t', 'com.x', 'e', 'alpha')).resolves.toEqual([]);
  });
});

describe('changeRollout', () => {
  const live = { name: 'v1', versionCodes: ['40'], status: 'completed' };
  const staged = { name: 'v2', versionCodes: ['45'], status: 'inProgress', userFraction: 0.1 };
  const halted = { ...staged, status: 'halted' };

  it('halts and resumes at the share it was at, leaving the live release alone', async () => {
    let sent = google([live, staged]);
    await expect(changeRollout(cfg, 'HALT', null)).resolves.toEqual(['45']);
    expect(sent.track.releases).toEqual([live, halted]);
    sent = google([live, halted]);
    await changeRollout(cfg, 'RESUME', null);
    expect(sent.track.releases).toEqual([live, staged]);
  });

  it('widens to the share asked for', async () => {
    const sent = google([live, staged]);
    await changeRollout(cfg, 'SET', 0.5);
    expect(sent.track.releases[1]).toEqual({ ...staged, userFraction: 0.5 });
  });

  it('finishes by replacing what it was widening over', async () => {
    const sent = google([live, staged]);
    await changeRollout(cfg, 'COMPLETE', null);
    expect(sent.track.releases).toEqual([{ name: 'v2', versionCodes: ['45'], status: 'completed' }]);
  });

  it('refuses when nothing is staged, throwing the edit away', async () => {
    const sent = google([live]);
    await expect(changeRollout(cfg, 'HALT', null)).rejects.toThrow('There is no staged rollout on the production track.');
    expect(sent).toEqual({ discarded: true, committed: false });
  });

  it('throws the edit away when Google refuses the commit, and copes with a release that names no codes', async () => {
    const sent = google([{ status: 'halted' }], true);
    await expect(changeRollout(cfg, 'RESUME', null)).rejects.toThrow('not allowed');
    expect(sent.discarded).toBe(true);
    google([{ status: 'halted' }]);
    await expect(changeRollout(cfg, 'RESUME', null)).resolves.toEqual([]);
  });
});
