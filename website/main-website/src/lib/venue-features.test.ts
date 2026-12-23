import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PARTNER_MCP_PAGE_PATH, VENUE_PLAN_GROUPS, VENUE_PLAN_KEYS } from '@duncit/utils';
import { describe, expect, it } from 'vitest';
import { WEBSITE_FALLBACK_FLAT } from './i18n';
import { PLAN_SHOT_SIZE, PLAN_SHOWCASE, PLAN_THUMB_SIZE, VENUE_FEATURES_PATH, planGroupShots, planOfGroup, planThumb, VENUE_SMART_SOLUTION_PICTURES, withSolutionPicture } from './venue-features';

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
    expect(VENUE_PLAN_GROUPS.map(planOfGroup)).toEqual(['FREE', 'FREE', 'BASIC', 'SMART', 'SMART', 'AI_SMART_PLUS', 'AI_SMART_PLUS', 'AI_SMART_PLUS']);
  });

  it('shows the AI assistant (MCP) group with a frame of its connecting video, captioned with its row', () => {
    expect(planGroupShots('ai')).toEqual([{ key: 'ai', src: '/venue-plans/ai.webp', altKey: 'venuePlans.shots.ai', captionKey: 'venuePlans.features.mcp.title' }]);
    expect(WEBSITE_FALLBACK_FLAT['venuePlans.features.mcp.title']).toBe('MCP connections');
  });

  it('lives where its links say it does', () => {
    expect(existsSync(join(site, 'src', 'pages', `${VENUE_FEATURES_PATH}.astro`))).toBe(true);
  });

  it('has the AI assistant (MCP) page where the partner site and the plans page link to it', () => {
    expect(existsSync(join(site, 'src', 'pages', `${PARTNER_MCP_PAGE_PATH}.astro`))).toBe(true);
  });
});

describe('the pictures of the Venue Smart offerings on /solutions', () => {
  it('has a real picture on disk, 16:9 and wide enough for its card, for every offering', () => {
    const pictures = Object.entries(VENUE_SMART_SOLUTION_PICTURES);

    expect(pictures.map(([slug]) => slug)).toHaveLength(7);
    for (const [slug, src] of pictures) {
      expect(existsSync(fileOf(src)), slug).toBe(true);
      expect(webpSize(src), slug).toEqual({ width: 1280, height: 720 });
    }
  });

  it('shows each offering a different picture', () => {
    const sources = Object.values(VENUE_SMART_SOLUTION_PICTURES);

    expect(new Set(sources).size).toBe(sources.length);
  });

  it('fills in a missing picture but keeps the one the Website portal set', () => {
    const bare = { slug: 'ai-footfall-counting', image_url: '' };
    const own = { slug: 'ai-footfall-counting', image_url: 'https://cdn.example/own.jpg' };

    expect(withSolutionPicture(bare)).toEqual({ slug: 'ai-footfall-counting', image_url: '/solutions/ai-footfall-counting.webp' });
    expect(withSolutionPicture(own)).toBe(own);
  });

  it('leaves an offering with no known picture empty, whatever its slug is called', () => {
    const unknown = { slug: 'host-pass', image_url: '' };
    const inherited = { slug: 'constructor', image_url: '' };

    expect(withSolutionPicture(unknown)).toBe(unknown);
    expect(withSolutionPicture(inherited)).toBe(inherited);
  });
});
