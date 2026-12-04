import { parseDuration, progressSeconds } from '../../ffmpeg-progress';

describe('parseDuration', () => {
  it('reads the input length FFmpeg prints, in seconds', () => {
    expect(parseDuration('  Duration: 00:00:30.04, start: 0.000000, bitrate: 1205 kb/s')).toBe(30.04);
    expect(parseDuration('Duration: 01:02:03.5,')).toBe(3723.5);
  });

  it.each(['', 'Duration: N/A, bitrate: N/A', 'Duration: 00:00:00.00,'])('says nothing for %p', (text) => {
    expect(parseDuration(text)).toBeNull();
  });
});

describe('progressSeconds', () => {
  it('reads out_time_us and out_time_ms, both microseconds', () => {
    expect(progressSeconds('out_time_us=1500000')).toBe(1.5);
    expect(progressSeconds('out_time_ms=998458')).toBeCloseTo(0.998458);
    expect(progressSeconds('  out_time_us=0\r')).toBe(0);
  });

  it.each(['out_time=00:00:01.500000', 'frame=25', 'progress=end', 'out_time_us=N/A', ''])('ignores %p', (line) => {
    expect(progressSeconds(line)).toBeNull();
  });
});
