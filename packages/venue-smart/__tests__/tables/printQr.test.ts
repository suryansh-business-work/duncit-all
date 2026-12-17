import { afterEach, describe, expect, it, vi } from 'vitest';
import { printQr } from '../../src/tables/printQr';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('printQr', () => {
  it('prints a page holding only the QR and its name, then takes the frame away', () => {
    printQr('data:image/png;base64,AAAA', 'QR code for T1');
    const frame = document.querySelector('iframe');
    expect(frame).not.toBeNull();
    if (!frame) return;
    expect(frame).toHaveAttribute('aria-hidden', 'true');
    expect(frame.title).toBe('QR code for T1');
    expect(frame.srcdoc).toContain('<h1>QR code for T1</h1>');
    expect(frame.srcdoc).toContain('src="data:image/png;base64,AAAA"');
    expect(frame.srcdoc).not.toContain('<script');
    const print = vi.fn();
    if (frame.contentWindow) frame.contentWindow.print = print;
    frame.onload?.(new Event('load'));
    expect(print).toHaveBeenCalledTimes(1);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('prints nothing but still tidies up when the frame has lost its window', () => {
    printQr('data:image/png;base64,AAAA', 'T2');
    const frame = document.querySelector('iframe');
    if (!frame) throw new Error('no frame');
    Object.defineProperty(frame, 'contentWindow', { value: null });
    expect(() => frame.onload?.(new Event('load'))).not.toThrow();
    expect(document.querySelector('iframe')).toBeNull();
  });
});
