// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareLink } from '../share';
import { toast, TOAST_MS } from '../toast';

const copy = { linkCopied: 'Link copied', shareFailed: 'Could not share' };
const region = () => document.querySelector<HTMLElement>('[data-toast]');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('toast', () => {
  it('says the message in one polite live region and fades it after a while', () => {
    vi.useFakeTimers();
    toast('Hello');
    toast('Again');
    const node = region() as HTMLElement;
    expect(document.querySelectorAll('[data-toast]')).toHaveLength(1);
    expect(node.getAttribute('aria-live')).toBe('polite');
    expect(node.textContent).toBe('Again');
    expect(node.classList.contains('opacity-100')).toBe(true);
    vi.advanceTimersByTime(TOAST_MS);
    expect(node.classList.contains('opacity-0')).toBe(true);
  });
});

describe('shareLink', () => {
  it('uses the share sheet when there is one', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { share });
    expect(await shareLink('https://duncit.com/apps/x', 'X', copy)).toBe(true);
    expect(share).toHaveBeenCalledWith({ title: 'X', url: 'https://duncit.com/apps/x' });
  });

  it('copies the link and says so where there is no share sheet', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await shareLink('https://duncit.com/apps/x', 'X', copy)).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/apps/x');
    expect(region()?.textContent).toBe('Link copied');
  });

  it('is quiet when the visitor closes the share sheet', async () => {
    vi.stubGlobal('navigator', { share: vi.fn(async () => Promise.reject(new DOMException('closed', 'AbortError'))) });
    expect(await shareLink('u', 't', copy)).toBe(false);
    expect(region()).toBeNull();
  });

  it('says it could not share when copying fails too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => Promise.reject(new DOMException('denied', 'NotAllowedError'))) } });
    expect(await shareLink('u', 't', copy)).toBe(false);
    expect(region()?.textContent).toBe('Could not share');
    expect(warn).toHaveBeenCalled();
  });
});
