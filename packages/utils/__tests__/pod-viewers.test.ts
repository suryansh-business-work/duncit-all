import { describe, expect, it } from 'vitest';
import { POD_VIEWER_LABEL_KEY, podViewerName } from '../src/pod-viewers';

const t = (key: string) => `t:${key}`;

describe('podViewerName', () => {
  it('names every not-signed-in view the anonymous row, whatever else it carries', () => {
    expect(podViewerName({ anonymous: true, name: 'Ignored', username: 'ignored' }, t)).toBe(`t:${POD_VIEWER_LABEL_KEY.anonymous}`);
  });

  it('names a person by their name first, then by their @handle', () => {
    expect(podViewerName({ anonymous: false, name: 'Priya Menon', username: 'priya' }, t)).toBe('Priya Menon');
    expect(podViewerName({ anonymous: false, name: '', username: 'ravi_k' }, t)).toBe('@ravi_k');
    expect(podViewerName({ anonymous: false, name: null, username: 'ravi_k' }, t)).toBe('@ravi_k');
  });

  it('calls a signed-in row with neither a deleted account, never a blank line', () => {
    expect(podViewerName({ anonymous: false, name: null, username: null }, t)).toBe(`t:${POD_VIEWER_LABEL_KEY.deletedAccount}`);
    expect(podViewerName({ anonymous: false }, t)).toBe(`t:${POD_VIEWER_LABEL_KEY.deletedAccount}`);
  });
});
