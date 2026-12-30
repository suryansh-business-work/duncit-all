import { useId, useState, type FormEvent } from 'react';
import { OTP_6, toDigits } from '@duncit/regex';
import { errorText, fill, type BookingCopy } from '@duncit/earn-meeting';
import type { ProofTimer } from '@duncit/earn-meeting/react';
import { ERROR, FIELD, GHOST_BUTTON, LABEL, PRIMARY_BUTTON } from '../ui';

interface Props {
  copy: BookingCopy;
  /** Where the code went, as the visitor typed it. */
  destination: string;
  /** Echoed by a server with no sender configured (local and test runs only). */
  testCode: string | null;
  timer: ProofTimer;
  onVerify: (code: string) => Promise<void>;
  onResend: () => void;
}

/** Type the 6-digit code that was just sent; a wrong one says so and keeps the field. */
export function CodeEntry({ copy, destination, testCode, timer, onVerify, onResend }: Readonly<Props>) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = code.trim();
    if (!OTP_6.test(typed)) {
      setError(copy.codeInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    onVerify(typed).catch((error_: unknown) => {
      setError(errorText(error_, copy.genericError));
      setBusy(false);
    });
  };

  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      <p className="text-sm text-ink-soft" role="status">
        {fill(copy.codeSentTo, { destination })}
      </p>
      {testCode ? <p className="text-sm font-semibold text-ink">{fill(copy.testCode, { code: testCode })}</p> : null}
      <div>
        <label className={LABEL} htmlFor={id}>
          {copy.codeLabel}
        </label>
        <input
          id={id}
          className={`${FIELD} max-w-48 text-center font-head text-2xl tracking-[0.4em]`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => setCode(toDigits(event.target.value))}
        />
        {error ? (
          <p id={`${id}-error`} role="alert" className={ERROR}>
            {error}
          </p>
        ) : null}
      </div>
      {timer.expiryText ? (
        <p className="text-sm text-ink-soft" role="timer">
          {timer.expiryText}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>
          {busy ? copy.verifying : copy.verify}
        </button>
        <button type="button" className={GHOST_BUTTON} onClick={onResend} disabled={busy || timer.waiting}>
          {timer.resendText(copy.resend)}
        </button>
      </div>
    </form>
  );
}
