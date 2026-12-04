import { normalizeLineIconUrl } from '../../category.service';

describe('normalizeLineIconUrl', () => {
  it('keeps an https URL, trimmed, and clears blank values', () => {
    expect(normalizeLineIconUrl(' https://ik.imagekit.io/x/yoga.png ')).toBe('https://ik.imagekit.io/x/yoga.png');
    expect(normalizeLineIconUrl('')).toBe('');
    expect(normalizeLineIconUrl(null)).toBe('');
    expect(normalizeLineIconUrl(undefined)).toBe('');
  });

  it('refuses anything that is not an https URL', () => {
    for (const bad of ['http://ik.imagekit.io/x.png', 'yoga.png', 'javascript:alert(1)', 'data:image/png;base64,AAAA']) {
      expect(() => normalizeLineIconUrl(bad)).toThrow('Line icon must be an https:// image URL');
    }
  });
});
