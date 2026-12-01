import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadCopy, localeOf, t } from '../src/copy.js';
import { FALLBACK } from '../src/generated/copy.js';
import { FakeDuncit } from './fakes/duncit.js';

const ROOT = path.resolve(import.meta.dirname, '..');

let duncit: FakeDuncit;
let logged: string[];

beforeEach(async () => {
  duncit = await new FakeDuncit().start();
  logged = [];
});

afterEach(async () => {
  duncit.copy = [];
  await loadCopy(duncit.url, 'en-IN', () => undefined);
  await duncit.stop();
});

const load = (locale = 'hi-IN') => loadCopy(duncit.url, locale, (message) => logged.push(message));

describe('what the bridge says', () => {
  it('fills in its places, and leaves one it has nothing for as it is', () => {
    expect(t('gpuBridge.say.status', { name: 'Studio PC', host: 'server.duncit.com' })).toBe('Paired as "Studio PC" with server.duncit.com.');
    expect(t('gpuBridge.doctor.ramFree', { free: 0, total: 32_000 })).toBe('0 MB free of 32000 MB');
    expect(t('gpuBridge.say.status', { name: 'Studio PC' })).toContain('{host}');
  });

  it('is the server’s text first, in the language of this computer, and its own for what the server has not got', async () => {
    duncit.copy = [
      { key: 'gpuBridge.say.noClip', value: 'कोई क्लिप नहीं।' },
      { key: 'gpuBridge.say.running', value: '' },
      { key: 'shell.nav.users', value: 'उपयोगकर्ता' },
    ];
    await load();
    expect(duncit.locales).toEqual(['hi-IN']);
    expect(t('gpuBridge.say.noClip')).toBe('कोई क्लिप नहीं।');
    expect(t('gpuBridge.say.running')).toBe(FALLBACK['gpuBridge.say.running']);
    expect(t('gpuBridge.say.unpaired')).toBe(FALLBACK['gpuBridge.say.unpaired']);
    expect(logged).toEqual([]);
  });

  it('is its own when the server cannot be asked, and says so once', async () => {
    duncit.copyStatus = 503;
    await load();
    expect(t('gpuBridge.say.noClip')).toBe(FALLBACK['gpuBridge.say.noClip']);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('answered 503');
    await duncit.stop();
    await load();
    expect(logged).toHaveLength(2);
    expect(t('gpuBridge.say.noClip')).toBe(FALLBACK['gpuBridge.say.noClip']);
    await duncit.start();
  });

  it('is its own when the server answers an error, or something else entirely', async () => {
    duncit.copyStatus = 200;
    duncit.copy = 'no such field';
    await load();
    expect(t('gpuBridge.say.noClip')).toBe(FALLBACK['gpuBridge.say.noClip']);
  });

  it('is in the language the person asked for, or else the computer’s', () => {
    expect(localeOf({ DUNCIT_LOCALE: 'hi-IN' })).toBe('hi-IN');
    expect(localeOf({})).toBe(new Intl.DateTimeFormat().resolvedOptions().locale);
  });
});

describe('the texts this build came with', () => {
  it('are the localization bundle’s', () => {
    expect(() => execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'copy.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('are each said somewhere', () => {
    const sources = readdirSync(path.join(ROOT, 'src')).filter((name) => name.endsWith('.ts'));
    const code = sources.map((name) => readFileSync(path.join(ROOT, 'src', name), 'utf8')).join('\n');
    expect(Object.keys(FALLBACK).filter((key) => !code.includes(`'${key}'`))).toEqual([]);
  });
});
