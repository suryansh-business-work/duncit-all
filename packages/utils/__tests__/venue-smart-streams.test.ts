import { describe, expect, it, vi } from 'vitest';
import { mainVenueCameraInput } from '../src/venue-smart-cameras';
import {
  addVenueChannels,
  guessVenueStreamPath,
  readVenueStreamPath,
  takenVenueChannels,
  VENUE_STREAM_QUALITIES,
  venueStreamBrandOf,
  venueStreamBrands,
  venueStreamForm,
  venueStreamPath,
  venueStreamPathForChannel,
} from '../src/venue-smart-streams';

describe('a maker’s stream path', () => {
  it('fills each maker’s own path for the main and the sub stream', () => {
    expect(venueStreamPath('HIKVISION', 'MAIN')).toBe('/Streaming/Channels/101');
    expect(venueStreamPath('HIKVISION', 'SUB', 12)).toBe('/Streaming/Channels/1202');
    expect(venueStreamPath('DAHUA', 'MAIN', 2)).toBe('/cam/realmonitor?channel=2&subtype=0');
    expect(venueStreamPath('DAHUA', 'SUB', 2)).toBe('/cam/realmonitor?channel=2&subtype=1');
    expect(venueStreamPath('UNIVIEW', 'SUB', 4)).toBe('/unicast/c4/s1/live');
    expect(venueStreamPath('REOLINK', 'MAIN', 3)).toBe('/h264Preview_03_main');
    expect(venueStreamPath('REOLINK', 'SUB', 11)).toBe('/h264Preview_11_sub');
    expect(venueStreamPath('TPLINK', 'SUB')).toBe('/stream2');
  });

  it('reads every path it can fill back to the same maker, quality and channel', () => {
    for (const brand of venueStreamBrands(true)) {
      for (const { quality } of VENUE_STREAM_QUALITIES) {
        for (const channel of [1, 9, 10, 256]) {
          expect(readVenueStreamPath(` ${venueStreamPath(brand, quality, channel)} `)).toEqual({ brand, quality, channel });
        }
      }
    }
    expect(readVenueStreamPath('/stream1')).toEqual({ brand: 'TPLINK', quality: 'MAIN', channel: 1 });
  });

  it('knows nothing about a blank path, another maker’s, or a channel that cannot be', () => {
    for (const path of ['', '/', '/live', '/stream3', '/Streaming/Channels/02', '/Streaming/Channels/25701', '/Streaming/Channels/0102', '/Streaming/Channels/1.502', '/h264Preview_3_main']) {
      expect(readVenueStreamPath(path)).toBeNull();
    }
  });

  it('moves a known path to another channel, and leaves the rest alone', () => {
    expect(venueStreamPathForChannel('/Streaming/Channels/102', 4)).toBe('/Streaming/Channels/402');
    expect(venueStreamPathForChannel('/stream1', 4)).toBeNull();
    expect(venueStreamPathForChannel('/mine', 4)).toBeNull();
  });

  it('offers a recorder only the makers whose path names a channel', () => {
    expect(venueStreamBrands(true)).toEqual(['HIKVISION', 'DAHUA', 'UNIVIEW', 'REOLINK']);
    expect(venueStreamBrands(false)).toContain('TPLINK');
  });

  it('reads a camera’s form back from its path, and never moves it', () => {
    const form = venueStreamForm('/stream1', false, []);
    expect(form).toEqual({ brands: venueStreamBrands(false), known: { brand: 'TPLINK', quality: 'MAIN', channel: 1 }, channel: 1, moved: null });
    expect(venueStreamForm('/Streaming/Channels/302', false, [])).toMatchObject({ known: { quality: 'SUB' }, channel: 3, moved: null });
    expect(venueStreamForm('/mine', false, [])).toMatchObject({ known: null, channel: 1, moved: null });
  });

  it('moves a recorder’s path onto the first channel typed, and shows a maker without channels as Other', () => {
    expect(venueStreamForm('/Streaming/Channels/102', true, [4, 7])).toMatchObject({ known: { brand: 'HIKVISION' }, channel: 4, moved: '/Streaming/Channels/402' });
    expect(venueStreamForm('/Streaming/Channels/102', true, [])).toMatchObject({ channel: 1, moved: '/Streaming/Channels/102' });
    expect(venueStreamForm('/stream1', true, [4])).toEqual({ brands: venueStreamBrands(true), known: null, channel: 4, moved: null });
  });

  it('tells the maker from what the camera calls itself', () => {
    expect(venueStreamBrandOf('HIKVISION DS-2CD2143')).toBe('HIKVISION');
    expect(venueStreamBrandOf('CP PLUS Dome')).toBe('DAHUA');
    expect(venueStreamBrandOf('Front door')).toBeNull();
    expect(guessVenueStreamPath('Dahua NVR', true, 2)).toBe('/cam/realmonitor?channel=2&subtype=1');
    expect(guessVenueStreamPath('Tapo C200', false)).toBe('/stream2');
    expect(guessVenueStreamPath('Tapo C200', true)).toBe('');
    expect(guessVenueStreamPath('Front door', false)).toBe('');
  });
});

describe('adding several recorder channels', () => {
  const at = (host: string, channel: number | null) => ({ network: { host, channel } });

  it('finds the channels a recorder already has, by its address', () => {
    const cameras = [at('192.168.1.9', 1), at('192.168.1.9', null), at('192.168.1.8', 2), at('NVR.local', 5), { network: null }, {}];
    expect([...takenVenueChannels(cameras, ' 192.168.1.9 ')]).toEqual([1]);
    expect([...takenVenueChannels(cameras, 'nvr.LOCAL')]).toEqual([5]);
  });

  it('adds one after the other, skips what is there and carries on past a refusal', async () => {
    const order: string[] = [];
    const save = vi.fn(async (input: string) => {
      order.push(`start ${input}`);
      await Promise.resolve();
      if (input === 'c') throw new Error('Too many cameras');
      order.push(`end ${input}`);
    });
    const plans = [
      { channel: 1, input: 'a' },
      { channel: 2, input: 'b' },
      { channel: 3, input: 'c' },
      { channel: 4, input: 'd' },
    ];
    const results = await addVenueChannels(plans, new Set([1]), save, (error) => (error as Error).message);
    expect(results).toEqual([
      { channel: 1, state: 'EXISTS' },
      { channel: 2, state: 'ADDED' },
      { channel: 3, state: 'FAILED', reason: 'Too many cameras' },
      { channel: 4, state: 'ADDED' },
    ]);
    expect(order).toEqual(['start b', 'end b', 'start c', 'start d', 'end d']);
  });
});

it('makes a saved camera its door’s main one and changes nothing else', () => {
  const camera = { id: 'c1', venue_id: 'v1', name: 'Gate', area: 'Main', kind: 'IP', purpose: 'ENTRY', is_primary: false, network: { host: '192.168.1.9' } };
  expect(mainVenueCameraInput(camera)).toMatchObject({ id: 'c1', name: 'Gate', area: 'Main', is_primary: true, network: { host: '192.168.1.9' } });
});
