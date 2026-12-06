import { useEffect, useId, useState } from 'react';
import { requestCaptchaChallenge, type CaptchaCopy } from '@duncit/captcha';
import { ERROR, FIELD, GHOST_BUTTON, LABEL } from '../ui';

export interface CaptchaValue {
  token: string;
  answer: string;
}

interface Props {
  graphqlUrl: string;
  copy: CaptchaCopy;
  value: CaptchaValue;
  /** Must be stable (a state setter): a new one would fetch a new challenge. */
  onChange: (value: CaptchaValue) => void;
  /** Bumped by the parent after every send: a code is spent whether the answer was right or not. */
  reloadKey: number;
  /** Why the server refused the last answer, already in words. */
  error: string | null;
}

/**
 * The shared human check (@duncit/captcha's client and words), drawn for a
 * React form. It asks for a fresh code on mount, on Refresh and whenever the
 * parent says the last one was spent.
 */
export function CaptchaField({ graphqlUrl, copy, value, onChange, reloadKey, error }: Readonly<Props>) {
  const [image, setImage] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [refreshes, setRefreshes] = useState(0);
  const id = useId();

  useEffect(() => {
    const controller = new AbortController();
    setImage('');
    onChange({ token: '', answer: '' });
    requestCaptchaChallenge(graphqlUrl, controller.signal).then((challenge) => {
      if (controller.signal.aborted) return;
      setUnavailable(!challenge);
      setImage(challenge?.image ?? '');
      onChange({ token: challenge?.token ?? '', answer: '' });
    });
    return () => controller.abort();
  }, [graphqlUrl, reloadKey, refreshes, onChange]);

  const message = unavailable ? copy.unavailable : error;
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        {copy.label}
      </label>
      <p className="mb-2 text-sm text-ink-soft">{copy.hint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid h-14 w-40 place-items-center overflow-hidden rounded-2xl border border-line bg-surface">
          {image ? <img src={image} alt={copy.imageAlt} className="h-full w-full object-contain" /> : <span className="text-xs text-ink-soft">{copy.loading}</span>}
        </div>
        <button type="button" className={GHOST_BUTTON} onClick={() => setRefreshes((n) => n + 1)}>
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          {copy.refresh}
        </button>
      </div>
      <input
        id={id}
        className={`${FIELD} mt-3`}
        autoComplete="off"
        value={value.answer}
        aria-invalid={!!message}
        aria-describedby={message ? `${id}-error` : undefined}
        onChange={(event) => onChange({ ...value, answer: event.target.value })}
      />
      {message ? (
        <p id={`${id}-error`} role="alert" className={ERROR}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
