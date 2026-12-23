import { describe, expect, it } from 'vitest';
import { monitorOf, pulseSinks, sinkName } from '../../src/audio/pulse.ts';
import { fakeSpawn } from '../helpers/process.ts';

describe('sinkName', () => {
  it('makes one sink name per session that PulseAudio accepts', () => {
    expect(sinkName('a1-b2_c3')).toBe('notetaker_a1_b2_c3');
    expect(monitorOf({ name: 'notetaker_x', module: '3' })).toBe('notetaker_x.monitor');
  });
});

describe('pulseSinks', () => {
  it('loads a null sink named for the session and keeps its module index', async () => {
    const tools = fakeSpawn();
    const creating = pulseSinks('/usr/bin/pactl', tools.spawn).create('sess-01');
    await tools.latest().end(0, '27\n');
    await expect(creating).resolves.toEqual({ name: 'notetaker_sess_01', module: '27' });
    expect(tools.starts()[0]?.slice(0, 2)).toEqual([
      '/usr/bin/pactl',
      ['load-module', 'module-null-sink', 'sink_name=notetaker_sess_01', 'sink_properties=device.description=notetaker_sess_01'],
    ]);
  });

  it('refuses an answer that is not a module index', async () => {
    const tools = fakeSpawn();
    const creating = pulseSinks('pactl', tools.spawn).create('sess-01');
    await tools.latest().end(0, 'Connection refused\n');
    await expect(creating).rejects.toMatchObject({ code: 'AUDIO_FAILED', status: 500 });
  });

  it('unloads exactly the module it loaded', async () => {
    const tools = fakeSpawn();
    const removing = pulseSinks('pactl', tools.spawn).remove({ name: 'notetaker_x', module: '27' });
    await tools.latest().end(0);
    await removing;
    expect(tools.starts()[0]?.slice(0, 2)).toEqual(['pactl', ['unload-module', '27']]);
  });

  it('fails when pactl fails', async () => {
    const tools = fakeSpawn();
    const removing = pulseSinks('pactl', tools.spawn).remove({ name: 'notetaker_x', module: '27' });
    await tools.latest().end(1, '', 'No such module');
    await expect(removing).rejects.toMatchObject({ code: 'TOOL_FAILED' });
  });
});
