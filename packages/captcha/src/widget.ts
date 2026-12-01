import { requestCaptchaChallenge } from './client';
import { CAPTCHA_RELOAD_EVENT } from './dom';

/**
 * The widget's behaviour, read from the markup under its root: the Astro
 * component renders that markup at build time, and a form made in the browser
 * renders the same markup itself.
 *
 * Root `[data-captcha-root]`: `data-graphql`, `data-defer` and the
 * `data-msg-required|wrong|expired|unavailable` sentences; inside it
 * `[data-captcha-image]`, `[data-captcha-token]`, `[name="captcha_answer"]`,
 * `[data-captcha-error]` and `[data-captcha-refresh]`.
 */
interface Parts {
  image: HTMLImageElement;
  token: HTMLInputElement;
  answer: HTMLInputElement;
  error: HTMLElement;
  refresh: HTMLButtonElement;
}

function partsOf(root: HTMLElement): Parts | null {
  const image = root.querySelector<HTMLImageElement>('[data-captcha-image]');
  const token = root.querySelector<HTMLInputElement>('[data-captcha-token]');
  const answer = root.querySelector<HTMLInputElement>('[name="captcha_answer"]');
  const error = root.querySelector<HTMLElement>('[data-captcha-error]');
  const refresh = root.querySelector<HTMLButtonElement>('[data-captcha-refresh]');
  return image && token && answer && error && refresh ? { image, token, answer, error, refresh } : null;
}

/** Wires one widget. Every instance reads its own data attributes; the returned function lets go of it. */
export function mountCaptcha(root: HTMLElement): () => void {
  const parts = partsOf(root);
  if (!parts) return () => undefined;
  const { image, token, answer, error, refresh } = parts;
  const { graphql = '', defer, msgRequired, msgWrong, msgExpired, msgUnavailable = '' } = root.dataset;
  const listening = new AbortController();
  const { signal } = listening;

  const say = (message: string) => {
    error.textContent = message;
  };

  // `defaultValue` tracks `value` throughout, so a form calling `reset()`
  // after a successful send keeps the code we just fetched instead of
  // restoring the empty one this input was rendered with.
  const setToken = (value: string) => {
    token.value = value;
    token.defaultValue = value;
  };

  let inFlight = false;
  /** Never rejects: an unreachable API answers null (requestCaptchaChallenge). */
  const reload = async (): Promise<void> => {
    if (inFlight) return;
    inFlight = true;
    refresh.disabled = true;
    setToken('');
    const challenge = await requestCaptchaChallenge(graphql, signal);
    inFlight = false;
    refresh.disabled = false;
    if (signal.aborted) return;
    if (!challenge) {
      say(msgUnavailable);
      return;
    }
    image.src = challenge.image;
    setToken(challenge.token);
  };

  refresh.addEventListener(
    'click',
    () => {
      say('');
      answer.value = '';
      answer.focus();
      reload();
    },
    { signal }
  );

  // `required` is only ever set on a VISIBLE control: the browser refuses to
  // report a validity error it cannot focus, which would deadlock the form.
  const reveal = () => {
    root.hidden = false;
    answer.required = true;
  };

  // The form asks for a new code after every attempt (a code is spent whether
  // the answer was right or wrong) and says why when it knows.
  root.addEventListener(
    CAPTCHA_RELOAD_EVENT,
    (event) => {
      const code = (event as CustomEvent<{ code?: string | null } | null>).detail?.code;
      const messages: Record<string, string | undefined> = { required: msgRequired, wrong: msgWrong, expired: msgExpired };
      say((code && messages[code]) || '');
      answer.value = '';
      // A deferred widget that never revealed itself (an address filled in by
      // a password manager, say) must appear NOW, or the server's refusal
      // lands on a form with nothing on it to explain the refusal.
      reveal();
      reload();
    },
    { signal }
  );

  if (defer) {
    // Revealed on the first keystroke anywhere in the form, and only once.
    root.closest('form')?.addEventListener(
      'input',
      () => {
        reveal();
        reload();
      },
      { once: true, signal }
    );
  } else {
    reveal();
    reload();
  }
  return () => listening.abort();
}
