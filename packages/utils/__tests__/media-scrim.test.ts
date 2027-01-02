import { describe, expect, it } from 'vitest';
import { MEDIA_SCRIM } from '../src';

const alphaOf = (colour: string) => Number(colour.slice(colour.lastIndexOf(',') + 1, -1));
const linear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Contrast of white ink on black scrims laid over a picture of one grey (0 black, 1 white). */
const contrast = (picture: number, ...alphas: number[]) =>
  1.05 / (linear(alphas.reduce((ground, alpha) => ground * (1 - alpha), picture)) + 0.05);

const PICTURES = [0, 0.25, 0.5, 0.75, 1];
const text = alphaOf(MEDIA_SCRIM.text);

describe('media scrims keep WCAG 2.2 AA on any picture, plain white included', () => {
  it.each(PICTURES)('reads white words at 4.5:1 on a %s grey picture, on a chip too', (picture) => {
    expect(contrast(picture, text)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(picture, text, alphaOf(MEDIA_SCRIM.chip))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PICTURES)('shows an icon at 3:1 on a %s grey picture', (picture) => {
    expect(contrast(picture, alphaOf(MEDIA_SCRIM.control))).toBeGreaterThanOrEqual(3);
  });

  it('is as light as it can be: 5% less behind words or icons would fail on white', () => {
    expect(contrast(1, text - 0.05)).toBeLessThan(4.5);
    expect(contrast(1, alphaOf(MEDIA_SCRIM.control) - 0.05)).toBeLessThan(3);
  });
});
