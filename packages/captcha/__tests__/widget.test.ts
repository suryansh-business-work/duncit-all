import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadCaptcha, showCaptchaFailure } from '../src/dom';
import { mountCaptcha } from '../src/widget';

const challenge = (token: string) => ({ data: { captchaChallenge: { token, image: `data:image/svg+xml,${token}`, expires_in: 120 } } });

let fetchFn: ReturnType<typeof vi.fn>;
let answers: unknown[];

/** The markup Captcha.astro renders, inside the form it protects. */
function build({ defer = false, without = '' } = {}) {
  document.body.innerHTML = `
    <form>
      <input name="email" />
      <div data-captcha-root data-graphql="https://api.test/graphql" data-defer="${defer ? '1' : ''}"
        data-msg-required="Type the code" data-msg-wrong="Wrong code" data-msg-expired="Code expired"
        data-msg-unavailable="No code right now" ${defer ? 'hidden' : ''}>
        <img data-captcha-image />
        <button type="button" data-captcha-refresh></button>
        <input name="captcha_answer" />
        <input type="hidden" name="captcha_token" data-captcha-token value="" />
        <p data-captcha-error></p>
      </div>
    </form>`;
  if (without) document.querySelector(without)?.remove();
  const root = document.querySelector('[data-captcha-root]') as HTMLElement;
  return {
    root,
    form: document.querySelector('form') as HTMLFormElement,
    token: () => (root.querySelector('[data-captcha-token]') as HTMLInputElement).value,
    answer: root.querySelector('[name="captcha_answer"]') as HTMLInputElement,
    refresh: root.querySelector('[data-captcha-refresh]') as HTMLButtonElement,
    image: root.querySelector('[data-captcha-image]') as HTMLImageElement,
    error: () => root.querySelector('[data-captcha-error]')?.textContent,
  };
}

async function settle(turns = 10): Promise<void> {
  if (turns === 0) return;
  await Promise.resolve();
  await settle(turns - 1);
}

beforeEach(() => {
  answers = [challenge('one'), challenge('two'), challenge('three')];
  fetchFn = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(answers.shift()) }));
  vi.stubGlobal('fetch', fetchFn);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('mountCaptcha', () => {
  it('draws a code at once and makes the answer required', async () => {
    const widget = build();
    mountCaptcha(widget.root);
    expect(widget.refresh.disabled).toBe(true);
    await settle();

    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://api.test/graphql');
    expect(widget.image.src).toBe('data:image/svg+xml,one');
    expect(widget.token()).toBe('one');
    expect(widget.answer.required).toBe(true);
    expect(widget.refresh.disabled).toBe(false);
  });

  it('keeps the fetched code when the form is reset after a send', async () => {
    const widget = build();
    mountCaptcha(widget.root);
    await settle();
    widget.form.reset();

    expect(widget.token()).toBe('one');
  });

  it('asks for another code on refresh, once at a time, and empties what was typed', async () => {
    const widget = build();
    mountCaptcha(widget.root);
    await settle();
    widget.answer.value = 'half';
    widget.refresh.click();
    reloadCaptcha(widget.form);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await settle();

    expect(widget.token()).toBe('two');
    expect(widget.answer.value).toBe('');
    expect(document.activeElement).toBe(widget.answer);
  });

  it.each([
    ['CAPTCHA_REQUIRED', 'Type the code'],
    ['CAPTCHA_WRONG', 'Wrong code'],
    ['CAPTCHA_EXPIRED', 'Code expired'],
    ['BAD_USER_INPUT', ''],
  ])('says why a new code is asked for: %s', async (code, message) => {
    const widget = build();
    mountCaptcha(widget.root);
    await settle();
    showCaptchaFailure(widget.form, [{ extensions: { code } }]);

    expect(widget.error()).toBe(message);
  });

  it('redraws without a reason when nothing says why', async () => {
    const widget = build();
    mountCaptcha(widget.root);
    await settle();
    widget.root.dispatchEvent(new CustomEvent('duncit:captcha-reload'));
    await settle();

    expect(widget.token()).toBe('two');
    expect(widget.error()).toBe('');
  });

  it('says so when no code can be fetched, and leaves no token behind', async () => {
    answers = [{ data: { captchaChallenge: null } }];
    const widget = build();
    mountCaptcha(widget.root);
    await settle();

    expect(widget.error()).toBe('No code right now');
    expect(widget.token()).toBe('');
  });

  it('stays out of sight until the form is typed in when it is deferred', async () => {
    const widget = build({ defer: true });
    mountCaptcha(widget.root);
    await settle();
    expect(fetchFn).not.toHaveBeenCalled();
    expect(widget.root.hidden).toBe(true);

    widget.form.dispatchEvent(new Event('input'));
    widget.form.dispatchEvent(new Event('input'));
    await settle();
    expect(widget.root.hidden).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('waits quietly when it is deferred outside any form', async () => {
    const widget = build({ defer: true });
    document.body.append(widget.root);
    mountCaptcha(widget.root);
    await settle();

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('lets go of the widget: a late code is dropped and nothing listens any more', async () => {
    const widget = build();
    const release = mountCaptcha(widget.root);
    release();
    await settle();
    expect(widget.token()).toBe('');

    widget.refresh.click();
    reloadCaptcha(widget.form);
    await settle();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('copes with a root that carries no settings at all', async () => {
    const widget = build();
    for (const name of [...widget.root.getAttributeNames()]) if (name !== 'data-captcha-root') widget.root.removeAttribute(name);
    answers = [{ data: {} }];
    mountCaptcha(widget.root);
    await settle();

    expect(fetchFn.mock.calls[0]?.[0]).toBe('');
    expect(widget.error()).toBe('');
  });

  it.each(['[data-captcha-image]', '[data-captcha-token]', '[name="captcha_answer"]', '[data-captcha-error]', '[data-captcha-refresh]'])(
    'leaves incomplete markup alone: %s is missing',
    async (selector) => {
      const widget = build({ without: selector });
      expect(() => mountCaptcha(widget.root)()).not.toThrow();
      await settle();

      expect(fetchFn).not.toHaveBeenCalled();
    }
  );
});
