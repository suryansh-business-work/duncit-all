import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ERROR_REVEAL_DELAY_MS, showFirstError, showFirstErrorSoon } from '../showFirstError';

const SCOPES = ['[data-testid="a"]', '[data-testid="b"]'];
const scrollIntoView = vi.fn();

const draw = (html: string) => {
  document.body.innerHTML = html;
};

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('showFirstError', () => {
  it('goes to the topmost error inside the scopes and focuses its input', () => {
    // A browser without matchMedia still scrolls, smoothly.
    vi.stubGlobal('matchMedia', undefined);
    draw(
      '<input aria-invalid="true" id="outside" />' +
        '<div data-testid="b"><div class="MuiFormControl-root"><label class="Mui-error">City</label><input id="city" /></div></div>' +
        '<div data-testid="a"><input aria-invalid="true" id="later" /></div>',
    );
    expect(showFirstError(SCOPES)).toBe(true);
    expect(document.activeElement?.id).toBe('city');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
  });

  it('focuses an invalid input itself, without animating for reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    draw('<div data-testid="a"><input aria-invalid="true" id="pin" /></div>');
    expect(showFirstError(SCOPES)).toBe(true);
    expect(document.activeElement?.id).toBe('pin');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('only scrolls to an error that has no control to focus', () => {
    draw('<div data-testid="a"><p class="Mui-error">Pick one</p></div>');
    expect(showFirstError(SCOPES)).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(document.body);
  });

  it('does nothing when the scopes draw no error', () => {
    draw('<div data-testid="a"><input /></div>');
    expect(showFirstError(SCOPES)).toBe(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('waits for the errors to be drawn before looking', () => {
    vi.useFakeTimers();
    showFirstErrorSoon(SCOPES);
    draw('<div data-testid="a"><input aria-invalid="true" id="line1" /></div>');
    vi.advanceTimersByTime(ERROR_REVEAL_DELAY_MS - 1);
    expect(scrollIntoView).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(document.activeElement?.id).toBe('line1');
  });
});
