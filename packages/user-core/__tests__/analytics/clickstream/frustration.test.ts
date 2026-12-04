import { describe, expect, it } from 'vitest';
import { createFrustrationDetector } from '../../../src/analytics/clickstream/frustration';

function detector() {
  let clock = 0;
  const detect = createFrustrationDetector({ now: () => clock });
  return { detect, at: (ms: number) => { clock = ms; } };
}

describe('createFrustrationDetector', () => {
  it('calls three presses on one spot within a second a rage click, and starts over after it', () => {
    const { detect, at } = detector();
    at(0);
    expect(detect.press(0.5, 0.5)).toBeNull();
    at(200);
    expect(detect.press(0.51, 0.5)).toBeNull();
    at(400);
    expect(detect.press(0.5, 0.52)).toBe('rage_click');
    at(500);
    expect(detect.press(0.5, 0.5)).toBeNull();
  });

  it('does not call presses far apart, or more than a second apart, a rage click', () => {
    const { detect, at } = detector();
    at(0);
    detect.press(0.1, 0.1);
    at(100);
    detect.press(0.9, 0.9);
    at(200);
    expect(detect.press(0.5, 0.5)).toBeNull();
    at(1_500);
    detect.press(0.5, 0.5);
    at(2_600);
    expect(detect.press(0.5, 0.5)).toBeNull();
  });

  it('ignores presses with no position for rage, but counts the same control pressed again and again', () => {
    const { detect, at } = detector();
    for (let index = 0; index < 3; index += 1) {
      at(index * 900);
      expect(detect.press(null, null, 'save')).toBeNull();
    }
    at(2_700);
    expect(detect.press(null, null, 'save')).toBe('repeated_click');
    at(2_800);
    expect(detect.press(null, null, '')).toBeNull();
  });

  it('notices going back and forth between the same two screens', () => {
    const { detect } = detector();
    expect(detect.screen('A')).toBeNull();
    expect(detect.screen('B')).toBeNull();
    expect(detect.screen('A')).toBeNull();
    expect(detect.screen('B')).toBe('repeated_navigation');
    expect(detect.screen('C')).toBeNull();
    expect(detect.screen('C')).toBeNull();
    expect(detect.screen('C')).toBeNull();
    // The same screen four times running is not going back and forth.
    expect(detect.screen('C')).toBeNull();
  });

  it('calls four back presses within ten seconds excessive', () => {
    const { detect, at } = detector();
    at(0);
    detect.back();
    at(20_000);
    detect.back();
    at(21_000);
    detect.back();
    at(22_000);
    expect(detect.back()).toBeNull();
    at(23_000);
    expect(detect.back()).toBe('excessive_back');
    at(23_500);
    expect(detect.back()).toBeNull();
  });

  it('flags the third validation failure of a field once, until the form starts over', () => {
    const { detect } = detector();
    expect(detect.validationFailed('email')).toBeNull();
    expect(detect.validationFailed('email')).toBeNull();
    expect(detect.validationFailed('email')).toBe('repeated_validation_failure');
    expect(detect.validationFailed('email')).toBeNull();
    detect.resetForm();
    detect.validationFailed('email');
    detect.validationFailed('email');
    expect(detect.validationFailed('email')).toBe('repeated_validation_failure');
  });

  it('reads the real clock by default', () => {
    const detect = createFrustrationDetector();
    expect(detect.back()).toBeNull();
  });
});
