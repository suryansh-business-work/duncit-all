import { useState } from 'react';
import { captchaErrorCode, type CaptchaCopy } from '@duncit/captcha';
import { errorsOf, errorText, gqlRequest } from '../api';
import { fill, type BookingCopy } from '../copy';
import { REQUEST_EMAIL_OTP, VERIFY_EMAIL_OTP, type EmailOtpSent, type EmailProof } from '../operations';
import { ERROR, PRIMARY_BUTTON } from '../ui';
import { CaptchaField, type CaptchaValue } from './CaptchaField';
import { CodeEntry } from './CodeEntry';

interface Props {
  graphqlUrl: string;
  name: string;
  email: string;
  copy: BookingCopy;
  captchaCopy: CaptchaCopy;
  onVerified: (proof: EmailProof) => void;
}

/**
 * The email proof every booking needs: pass the human check, receive a code,
 * type it. The proof it returns is what books the call — nothing is written
 * without it.
 */
export function EmailStep({ graphqlUrl, name, email, copy, captchaCopy, onVerified }: Readonly<Props>) {
  const [captcha, setCaptcha] = useState<CaptchaValue>({ token: '', answer: '' });
  const [captchaKey, setCaptchaKey] = useState(0);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<EmailOtpSent | null>(null);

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
      .then((data) => setSent(data.requestEarnMeetingEmailOtp))
      .catch((failure: unknown) => {
        const code = captchaErrorCode(errorsOf(failure));
        if (code) setCaptchaError(captchaCopy[code]);
        else setSendError(errorText(failure, copy.genericError));
      })
      .finally(() => {
        // A captcha code is spent whether the answer was right or wrong.
        setCaptchaKey((n) => n + 1);
        setSending(false);
      });
  };

  const verify = async (code: string) => {
    const data = await gqlRequest<{ verifyEarnMeetingEmailOtp: EmailProof }>(graphqlUrl, VERIFY_EMAIL_OTP, { input: { email, code } }, copy.genericError);
    onVerified(data.verifyEarnMeetingEmailOtp);
  };

  if (sent) {
    return <CodeEntry copy={copy} destination={email} testCode={sent.test_code} onVerify={verify} onResend={() => setSent(null)} />;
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
