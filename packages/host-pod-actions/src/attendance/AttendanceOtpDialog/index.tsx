import { useEffect, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@apollo/client/react';
import {
  Alert,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { useOtpTimer } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { PodAttendanceLabels, PodAttendanceRow } from '@duncit/utils';
import OtpCodeField from './OtpCodeField';
import OtpRecipientFields from './OtpRecipientFields';
import { REQUEST_ATTENDANCE_OTP, VERIFY_ATTENDANCE_OTP } from '../queries';
import {
  attendanceOtpCodeSchema,
  attendanceOtpInitialValues,
  buildAttendanceOtpInput,
  buildAttendanceOtpSchema,
  type AttendanceOtpValues,
} from '../otp.form';

interface Props {
  podId: string;
  row: PodAttendanceRow | null;
  labels: PodAttendanceLabels;
  onClose: () => void;
  /** Fires with the spendable challenge once the code checks out. */
  onVerified: (challengeId: string) => void;
}

/** Hoisted so the three-way choice sits at nesting 0 (Sonar S3358). */
function sendLabel(sending: boolean, sent: boolean, labels: PodAttendanceLabels): string {
  if (sending) return labels.otpSending;
  return sent ? labels.otpResend : labels.otpSend;
}

/**
 * Prove the attendee before the host marks them.
 *
 * Two steps in one dialog because they are one thought: confirm the name and
 * number the code goes to, then type the code back.
 *
 * Nothing is actually delivered yet — the server says so and hands back a test
 * code, which this renders. The challenge, its expiry, its attempt limit and
 * its single use are all real, so wiring a transport changes nothing here.
 */
export default function AttendanceOtpDialog({
  podId,
  row,
  labels,
  onClose,
  onVerified,
}: Readonly<Props>) {
  const { control, getValues, trigger, reset, setError, formState } = useForm<AttendanceOtpValues, any, AttendanceOtpValues>({
    resolver: zodResolver(buildAttendanceOtpSchema(labels)) as unknown as Resolver<AttendanceOtpValues, any, AttendanceOtpValues>,
    defaultValues: attendanceOtpInitialValues(row),
  });
  const [challengeId, setChallengeId] = useState('');
  const [testCode, setTestCode] = useState('');
  const timer = useOtpTimer();
  const { clear } = timer;
  const [request, requestState] = useMutation<any>(REQUEST_ATTENDANCE_OTP);
  const [verify, verifyState] = useMutation<any>(VERIFY_ATTENDANCE_OTP);

  // A different attendee is a different challenge — never carry the previous
  // one's verified code onto somebody else's row.
  useEffect(() => {
    reset(attendanceOtpInitialValues(row));
    setChallengeId('');
    setTestCode('');
  }, [row, reset]);

  // The wait belongs to the number the code went to: a corrected one starts fresh.
  const extension = useWatch({ control, name: 'extension' });
  const number = useWatch({ control, name: 'number' });
  useEffect(() => clear(), [row, extension, number, clear]);

  const send = async () => {
    // Everything except the code, which does not exist yet.
    const ok = await trigger(['name', 'extension', 'number', 'mediums']);
    if (!ok || !row) return;
    const result = await request({
      variables: { input: buildAttendanceOtpInput(getValues(), podId, row.membership_id) },
    });
    const issued = result.data?.requestPodAttendanceOtp;
    timer.sent(issued);
    setChallengeId(issued?.challenge_id ?? '');
    setTestCode(issued?.test_code ?? '');
  };

  const submitCode = async () => {
    const parsed = attendanceOtpCodeSchema(labels).safeParse(getValues('code'));
    if (!parsed.success) {
      setError('code', { message: parsed.error.issues[0]?.message });
      return;
    }
    await verify({ variables: { challenge_id: challengeId, otp: parsed.data.trim() } });
    onVerified(challengeId);
  };

  return (
    <Dialog
      open={!!row}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      data-testid="attendance-otp-dialog"
    >
      <DialogTitle sx={{ fontWeight: 800 }}>{labels.otpTitle}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.75} sx={{ pt: 0.5 }}>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {labels.otpBody(row?.name ?? '')}
          </Typography>

          <OtpRecipientFields control={control} labels={labels} />

          <DuncitButton
            variant={challengeId ? 'text' : 'contained'}
            onClick={() => {
              // The refusal itself is shown from requestState below.
              send().catch(timer.refused);
            }}
            disabled={requestState.loading || timer.waiting}
            data-testid="attendance-otp-send"
            sx={{ borderRadius: 999, fontWeight: 800, alignSelf: 'flex-start' }}
          >
            {timer.resendText(sendLabel(requestState.loading, !!challengeId, labels))}
          </DuncitButton>
          {requestState.error && <Alert severity="error">{requestState.error.message}</Alert>}

          {challengeId && (
            <OtpCodeField
              control={control}
              labels={labels}
              testCode={testCode}
              clock={timer.clock}
              verifyError={verifyState.error}
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} data-testid="attendance-otp-cancel">
          {labels.otpCancel}
        </DuncitButton>
        <DuncitButton
          variant="contained"
          disabled={!challengeId || verifyState.loading || formState.isSubmitting}
          onClick={() => {
            submitCode().catch(() => undefined);
          }}
          data-testid="attendance-otp-verify"
          sx={{ borderRadius: 999, fontWeight: 800 }}
        >
          {verifyState.loading ? labels.otpVerifying : labels.otpVerify}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
