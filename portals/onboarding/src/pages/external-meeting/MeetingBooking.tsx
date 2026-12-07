import { Alert, Stack } from '@mui/material';
import { previousStep, progressIndex, progressSteps, type MeetingKind, type Step } from '@duncit/earn-meeting';
import { useBookingFlow } from '@duncit/earn-meeting/react';
import { DoneStep } from './DoneStep';
import { BusyLine } from './LoadState';
import { Progress } from './Progress';
import { renderStep } from './stepView';
import { useBookingCopy } from './useBookingCopy';

export interface MeetingBookingProps {
  kind: MeetingKind;
  graphqlUrl: string;
  /** The Duncit web app, for "Open Duncit" once an account exists. */
  appUrl: string;
  homeUrl: string;
}

/**
 * The onboarding-call booking, step by step — the same flow, operations,
 * survey, codes and policies as the Earn with Duncit booking, from the shared
 * @duncit/earn-meeting rules and hooks; only the drawing is MUI.
 */
export function MeetingBooking({ kind, graphqlUrl, appUrl, homeUrl }: Readonly<MeetingBookingProps>) {
  const { copy, captcha } = useBookingCopy();
  const flowApi = useBookingFlow(graphqlUrl, kind, copy);
  const { flow, step, busy, notice, booking } = flowApi;
  const steps = progressSteps(kind, flow);
  const back = (from: Step) => {
    const target = previousStep(kind, flow, from);
    return target ? () => flowApi.goTo(target) : null;
  };

  if (step === 'done' && booking && flow.details) {
    return <DoneStep booking={booking} slot={flow.slot} email={flow.details.email} copy={copy} appUrl={appUrl} homeUrl={homeUrl} />;
  }

  // A freelancer's survey is looked up before anything else shows.
  const resolving = busy && step === 'slot' && !flow.emailToken;
  // The slot and details steps show the notice beside the box it is about.
  const showNotice = notice && step !== 'slot' && step !== 'details';

  return (
    <Stack spacing={3}>
      <Progress steps={steps} current={progressIndex(steps, step)} copy={copy} />
      {flow.hasAccount && flow.details?.create_account ? (
        <Alert severity="info" role="status">
          {copy.hasAccount}
        </Alert>
      ) : null}
      {showNotice ? <Alert severity="error">{notice}</Alert> : null}
      {busy && step !== 'category' ? <BusyLine label={resolving ? copy.loading : copy.booking} /> : null}
      {resolving ? null : renderStep(step, { kind, graphqlUrl, copy, captchaCopy: captcha, flowApi, back })}
    </Stack>
  );
}
