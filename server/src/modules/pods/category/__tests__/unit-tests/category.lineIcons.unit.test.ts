import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ALL_TAB_ICON, LINE_ICONS, LINE_ICON_DIR } from '../../category.lineIcons.migration';
import { normalizeLineIconUrl } from '../../category.service';

/** Width and height from a PNG's IHDR chunk. */
const pngSize = (file: string) => {
  const bytes = readFileSync(file);
  return { png: bytes.subarray(1, 4).toString('ascii') === 'PNG', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colourType: bytes[25] };
};

describe('bundled category line icons', () => {
  const files = [...new Set([...LINE_ICONS.map((icon) => icon.file), ALL_TAB_ICON])];

  it('ships a 512×512 PNG with an alpha channel for every mapped category and the All tab', () => {
    for (const file of files) {
      const full = path.join(LINE_ICON_DIR, `${file}.png`);
      expect(existsSync(full)).toBe(true);
      // Colour type 6 = RGBA: the transparent ground the apps tint over.
      expect(pngSize(full)).toEqual({ png: true, width: 512, height: 512, colourType: 6 });
    }
  });

  it('maps each category once (level + name + parent), and tells the two Wellness categories apart', () => {
    const keys = LINE_ICONS.map((icon) => `${icon.level}|${icon.name}|${icon.parent ?? ''}`);
    expect(new Set(keys).size).toBe(keys.length);
    const wellness = LINE_ICONS.filter((icon) => icon.name === 'Wellness');
    expect(wellness.map((icon) => icon.file).sort()).toEqual(['pet_wellness', 'wellness']);
  });
});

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
