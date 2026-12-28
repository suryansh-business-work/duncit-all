import { useState } from 'react';
import { captchaErrorCode } from '@duncit/captcha';
import { errorsOf, errorText, gqlRequest, fill, REQUEST_EMAIL_OTP, verifyEmailCode, type EmailOtpSent } from '@duncit/earn-meeting';
import { useProofTimer, type EmailStepProps } from '@duncit/earn-meeting/react';
import { ERROR, PRIMARY_BUTTON } from '../ui';
import { CaptchaField, type CaptchaValue } from './CaptchaField';
import { CodeEntry } from './CodeEntry';

/**
 * The email proof every booking needs: pass the human check, receive a code,
 * type it. The proof it returns is what books the call — nothing is written
 * without it.
 */
export function EmailStep({ graphqlUrl, name, email, copy, captchaCopy, onVerified }: Readonly<EmailStepProps>) {
  const [captcha, setCaptcha] = useState<CaptchaValue>({ token: '', answer: '' });
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Pick<EmailOtpSent, 'test_code'> | null>(null);
  const timer = useProofTimer(copy);

  const send = () => {
    if (!captcha.answer.trim()) {
      setCaptchaError(captchaCopy.required);
      return;
    }
    setSending(true);
    setSendError(null);
    setCaptchaError(null);
    const input = { name, email, captcha_token: captcha.token, captcha_answer: captcha.answer.trim() };
    gqlRequest<{ requestEarnMeetingEmailOtp: EmailOtpSent }>(graphqlUrl, REQUEST_EMAIL_OTP, { input }, copy.genericError)
      .then((data) => {
        timer.sent(data.requestEarnMeetingEmailOtp);
        setSent(data.requestEarnMeetingEmailOtp);
      })
      .catch((error: unknown) => {
        const tooSoon = timer.refused(error);
        const code = captchaErrorCode(errorsOf(error));
        if (code) setCaptchaError(captchaCopy[code]);
        // Asked again too soon: the code already sent is the one to type.
        else if (tooSoon) setSent({ test_code: null });
        else setSendError(errorText(error, copy.genericError));
      })
      .finally(() => {
        // A captcha code is spent whether the answer was right or wrong.
        setCaptchaKey((n) => n + 1);
        setSending(false);
      });
  };

  const verify = async (code: string) => {
    onVerified(await verifyEmailCode(graphqlUrl, email, code, copy.genericError));
  };

  if (sent) {
    return <CodeEntry copy={copy} destination={email} testCode={sent.test_code} timer={timer} onVerify={verify} onResend={() => setSent(null)} />;
  }

  return (
    <div className="grid gap-5">
      <p className="text-base text-ink-soft">{fill(copy.emailText, { email })}</p>
      <CaptchaField graphqlUrl={graphqlUrl} copy={captchaCopy} value={captcha} onChange={setCaptcha} reloadKey={captchaKey} error={captchaError} />
      {sendError ? (
        <p role="alert" className={ERROR}>
          {sendError}
        </p>
      ) : null}
      <div>
        <button type="button" className={PRIMARY_BUTTON} onClick={send} disabled={sending || !captcha.token}>
          {sending ? copy.sending : copy.sendCode}
        </button>
      </div>
    </div>
  );
}
