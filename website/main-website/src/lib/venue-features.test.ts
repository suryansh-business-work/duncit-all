import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENUE_PLAN_GROUPS, VENUE_PLAN_KEYS } from '@duncit/utils';
import { describe, expect, it } from 'vitest';
import { WEBSITE_FALLBACK_FLAT } from './i18n';
import { PLAN_SHOT_SIZE, PLAN_SHOWCASE, PLAN_THUMB_SIZE, VENUE_FEATURES_PATH, planGroupShots, planOfGroup, planThumb } from './venue-features';

const site = join(__dirname, '..', '..');
const fileOf = (src: string) => join(site, 'public', src);

/** Width and height from a WebP's own header (lossy, lossless or extended). */
const webpSize = (src: string): { width: number; height: number } => {
  const bytes = readFileSync(fileOf(src));
  expect(bytes.toString('latin1', 8, 12)).toBe('WEBP');
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
};

describe('the pictures of the venue plans', () => {
  it('has a screen for every feature group, saved at the size the page reserves for it', () => {
    const shots = VENUE_PLAN_GROUPS.flatMap((group) => planGroupShots(group.key));

    expect(shots.length).toBeGreaterThan(VENUE_PLAN_GROUPS.length);
    for (const shot of shots) expect(webpSize(shot.src), shot.src).toEqual(PLAN_SHOT_SIZE);
  });

  it('describes every screen in words, and captions it with a line of the pricing table', () => {
    const shots = [...VENUE_PLAN_GROUPS.flatMap((group) => planGroupShots(group.key)), ...PLAN_SHOWCASE];
    const keys = shots.flatMap((shot) => [shot.altKey, shot.captionKey]);

    expect(keys.filter((key) => !WEBSITE_FALLBACK_FLAT[key])).toEqual([]);
  });

  it('shows the kitchen beside the counter, and one screen for any other group', () => {
    expect(planGroupShots('counter').map((shot) => shot.key)).toEqual(['counter', 'kitchen']);
    expect(planGroupShots('tables').map((shot) => shot.key)).toEqual(['tables']);
  });

  it('has a small picture for every plan', () => {
    expect(VENUE_PLAN_KEYS.map(planThumb)).toContain('/venue-plans/plan-ai-smart-plus.webp');
    for (const plan of VENUE_PLAN_KEYS) expect(webpSize(planThumb(plan)), plan).toEqual(PLAN_THUMB_SIZE);
  });
});

describe('the features page', () => {
  it('names one plan for a group, because every row of it is sold by that plan', () => {
    for (const group of VENUE_PLAN_GROUPS) {
      expect(group.features.every((feature) => feature.from === planOfGroup(group)), group.key).toBe(true);
    }
    expect(VENUE_PLAN_GROUPS.map(planOfGroup)).toEqual(['FREE', 'FREE', 'BASIC', 'SMART', 'SMART', 'AI_SMART_PLUS']);
  });

  it('lives where its links say it does', () => {
    expect(existsSync(join(site, 'src', 'pages', `${VENUE_FEATURES_PATH}.astro`))).toBe(true);
  });
});
