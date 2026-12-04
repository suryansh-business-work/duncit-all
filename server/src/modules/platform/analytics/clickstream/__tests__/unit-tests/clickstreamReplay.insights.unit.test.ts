import { redactChunk } from '../../replay/clickstreamReplay.ingest';
import { sequenceGaps } from '../../replay/clickstreamSessions';
import { confidenceOf } from '../../intelligence/clickstreamInsights';

describe('sequenceGaps', () => {
  it('finds nothing missing in an empty or complete run', () => {
    expect(sequenceGaps([])).toEqual({ missing: 0, ranges: [] });
    expect(sequenceGaps([4])).toEqual({ missing: 0, ranges: [] });
    expect(sequenceGaps([0, 1, 2, 3])).toEqual({ missing: 0, ranges: [] });
  });

  it('counts every missing number and their ranges, whatever the order or repeats', () => {
    expect(sequenceGaps([5, 0, 3, 5, 3])).toEqual({ missing: 3, ranges: [{ from: 1, to: 2 }, { from: 4, to: 4 }] });
  });

  it('keeps counting past 50 gaps but lists only the first 50 ranges', () => {
    const everyOther = Array.from({ length: 102 }, (_, index) => index * 2);
    const gaps = sequenceGaps(everyOther);
    expect(gaps.missing).toBe(101);
    expect(gaps.ranges).toHaveLength(50);
    expect(gaps.ranges[49]).toEqual({ from: 99, to: 99 });
  });
});

describe('redactChunk', () => {
  it('redacts readable text keys at any depth and leaves structure and other keys alone', () => {
    const chunk = {
      type: 2,
      textContent: 'Call 9876543210',
      attributes: { value: 'priya@example.com', 'data-id': '12345678', placeholder: 'PIN 4821' },
      childNodes: [{ text: 'OTP 4821', id: 7 }, 'plain 99999999'],
    };
    expect(redactChunk(chunk)).toEqual({
      type: 2,
      textContent: 'Call #',
      attributes: { value: '[email]', 'data-id': '12345678', placeholder: 'PIN #' },
      childNodes: [{ text: 'OTP #', id: 7 }, 'plain 99999999'],
    });
  });

  it('leaves a non-string under a text key as it is', () => {
    expect(redactChunk({ value: 12345678, label: null })).toEqual({ value: 12345678, label: null });
  });

  it('passes primitives through', () => {
    expect(redactChunk('text 12345678')).toBe('text 12345678');
    expect(redactChunk(42)).toBe(42);
    expect(redactChunk(null)).toBeNull();
  });

  it('cuts a structure deeper than 60 levels instead of walking it', () => {
    let deep: Record<string, unknown> = { leaf: 'end' };
    for (let level = 0; level < 100; level += 1) deep = { c: deep };
    let node: unknown = redactChunk(deep);
    let objects = 0;
    while (node && typeof node === 'object') {
      objects += 1;
      node = Reflect.get(node, 'c');
    }
    expect(objects).toBe(61);
    expect(node).toBeNull();
  });
});

describe('confidenceOf', () => {
  it.each([
    [-5, 0],
    [0, 0],
    [1, 0],
    [2, 0.29],
    [4, 0.5],
    [100, 0.9],
    [400, 0.95],
    [10_000, 0.95],
  ])('reads a sample of %i as %s', (sample, confidence) => {
    expect(confidenceOf(sample)).toBe(confidence);
  });
});
