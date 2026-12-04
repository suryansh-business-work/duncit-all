// @vitest-environment node
// Node carries the real web streams (CompressionStream, DecompressionStream, Blob.stream) the browser uses.
import { describe, expect, it, vi } from 'vitest';
import { fetchGzipJson, inflateText, isGzip, toRecordingFrames, toWireFrames, wireframeAt } from '../../../src/pages/clickstream/sessions/replay/replay-data';

async function gzip(text: string): Promise<ArrayBuffer> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

describe('opening replay and recording files', () => {
  it('inflates gzipped text, and reads text that arrived already inflated', async () => {
    const packed = await gzip('{"ok":true}');
    expect(isGzip(new Uint8Array(packed))).toBe(true);
    expect(await inflateText(packed)).toBe('{"ok":true}');
    const plain = new TextEncoder().encode('[1,2]').buffer;
    expect(isGzip(new Uint8Array(plain))).toBe(false);
    expect(await inflateText(plain)).toBe('[1,2]');
  });

  it('fetches a signed link and parses the JSON inside', async () => {
    const body = await gzip('[{"t_ms":0,"data_b64":"AAA"}]');
    const fetcher = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    expect(await fetchGzipJson('https://files.test/chunk-1.json.gz', fetcher)).toEqual([{ t_ms: 0, data_b64: 'AAA' }]);
    expect(fetcher).toHaveBeenCalledWith('https://files.test/chunk-1.json.gz');
  });

  it('fails loudly on an expired or missing link', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('gone', { status: 403 }));
    await expect(fetchGzipJson('https://files.test/old.gz', fetcher)).rejects.toThrow('HTTP 403');
  });
});

describe('app wireframes', () => {
  const start = Date.parse('2026-12-02T10:00:00.000Z');

  it('puts every frame on the session clock, dropping what is not a frame', () => {
    const frames = toWireFrames(
      [
        { t: 500, screen: 'Home', components: [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }, { id: 'broken' }] },
        { t: start + 3000, screen: 'Home', components: [], touch: { x: 5, y: 5 } },
        { screen: 'NoTime' },
        null,
      ],
      start,
      start + 1000
    );
    expect(frames).toEqual([
      { t: 1500, screen: 'Home', components: [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }], touch: null },
      { t: 3000, screen: 'Home', components: [], touch: { x: 5, y: 5 } },
    ]);
    expect(toWireFrames({ not: 'an array' }, start, start)).toEqual([]);
  });

  it('merges deltas by component on one screen, and starts over on the next', () => {
    const frames = [
      { t: 0, screen: 'Home', components: [{ id: 'a', x: 0, y: 0, w: 10, h: 10 }], touch: null },
      { t: 100, screen: 'Home', components: [{ id: 'b', x: 0, y: 20, w: 10, h: 10 }], touch: { x: 1, y: 1 } },
      { t: 200, screen: 'Home', components: [{ id: 'a', x: 5, y: 0, w: 10, h: 10 }], touch: null },
      { t: 300, screen: 'Pod', components: [{ id: 'c', x: 0, y: 0, w: 50, h: 50 }], touch: null },
    ];
    expect(wireframeAt(frames, -1)).toBeNull();
    expect(wireframeAt(frames, 150)?.components.map((c) => c.id)).toEqual(['a', 'b']);
    expect(wireframeAt(frames, 150)?.touch).toEqual({ x: 1, y: 1 });
    expect(wireframeAt(frames, 250)?.components.find((c) => c.id === 'a')?.x).toBe(5);
    expect(wireframeAt(frames, 400)).toMatchObject({ screen: 'Pod', components: [{ id: 'c' }] });
  });

  it('keeps only real recording frames', () => {
    expect(toRecordingFrames([{ t_ms: 0, data_b64: 'x' }, { t_ms: 'late', data_b64: 'y' }, { data_b64: 'z' }])).toEqual([{ t_ms: 0, data_b64: 'x' }]);
    expect(toRecordingFrames('nope')).toEqual([]);
  });
});
