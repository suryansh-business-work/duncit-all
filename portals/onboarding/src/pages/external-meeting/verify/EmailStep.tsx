import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { captchaErrorCode } from '@duncit/captcha';
import { CaptchaField, useCaptcha } from '@duncit/captcha/mui';
import { errorsOf, errorText, fill, gqlRequest, REQUEST_EMAIL_OTP, verifyEmailCode, type EmailOtpSent } from '@duncit/earn-meeting';
import { useProofTimer, type EmailStepProps } from '@duncit/earn-meeting/react';
import { CodeEntry } from './CodeEntry';

interface CaptchaValues {
  answer: string;
}

/**
 * The email proof every booking needs: pass the human check, receive a code,
 * type it. The proof it returns is what books the call — nothing is written
 * without it.
 */
export function EmailStep({ graphqlUrl, name, email, copy, captchaCopy, onVerified }: Readonly<EmailStepProps>) {
  const captcha = useCaptcha(graphqlUrl);
  const schema = useMemo(() => z.object({ answer: z.string().trim().min(1, captchaCopy.required) }), [captchaCopy.required]);
  const { control, handleSubmit, setError, setValue } = useForm<CaptchaValues>({ resolver: zodResolver(schema), defaultValues: { answer: '' } });
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<Pick<EmailOtpSent, 'test_code'> | null>(null);
  const timer = useProofTimer(copy);

  const send = handleSubmit(async ({ answer }) => {
    setSending(true);
    setSendError(null);
    const input = { name, email, captcha_token: captcha.token, captcha_answer: answer };
    try {
      const data = await gqlRequest<{ requestEarnMeetingEmailOtp: EmailOtpSent }>(graphqlUrl, REQUEST_EMAIL_OTP, { input }, copy.genericError);
      timer.sent(data.requestEarnMeetingEmailOtp);
      setSent(data.requestEarnMeetingEmailOtp);
    } catch (error) {
      const tooSoon = timer.refused(error);
      const code = captchaErrorCode(errorsOf(error));
      if (code) setError('answer', { message: captchaCopy[code] });
      // Asked again too soon: the code already sent is the one to type.
      else if (tooSoon) setSent({ test_code: null });
      else setSendError(errorText(error, copy.genericError));
    } finally {
      // A captcha code is spent whether the answer was right or wrong.
      setValue('answer', '');
      captcha.reload();
      setSending(false);
    }
  });

  const verify = async (code: string) => {
    onVerified(await verifyEmailCode(graphqlUrl, email, code, copy.genericError));
  };

  if (sent) {
    return <CodeEntry copy={copy} destination={email} testCode={sent.test_code} timer={timer} onVerify={verify} onResend={() => setSent(null)} />;
  }

  return (
    <Stack component="form" spacing={2.5} noValidate onSubmit={send}>
      <Typography sx={{ color: 'text.secondary' }}>{fill(copy.emailText, { email })}</Typography>
      <CaptchaField control={control} name="answer" captcha={captcha} copy={captchaCopy} />
      {sendError ? <Alert severity="error">{sendError}</Alert> : null}
      <Box>
        <DuncitButton type="submit" variant="contained" disabled={sending || !captcha.token}>
          {sending ? copy.sending : copy.sendCode}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
