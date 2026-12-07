import { Alert, Stack } from '@mui/material';
import type { MeetingKind, Step } from '@duncit/earn-meeting';
import { bookingView, useBookingFlow } from '@duncit/earn-meeting/react';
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

/** The slot and details steps show the notice beside the box it is about. */
const INLINE_NOTICE: readonly Step[] = ['slot', 'details'];

/**
 * The onboarding-call booking, step by step — the same flow, operations,
 * survey, codes and policies as the Earn with Duncit booking, from the shared
 * @duncit/earn-meeting rules and hooks; only the drawing is MUI.
 */
export function MeetingBooking({ kind, graphqlUrl, appUrl, homeUrl }: Readonly<MeetingBookingProps>) {
  const { copy, captcha } = useBookingCopy();
  const flowApi = useBookingFlow(graphqlUrl, kind, copy);
  const view = bookingView(kind, flowApi, copy, INLINE_NOTICE);

  if (view.done) return <DoneStep {...view.done} copy={copy} appUrl={appUrl} homeUrl={homeUrl} />;

  return (
    <Stack spacing={3}>
      <Progress steps={view.steps} current={view.current} copy={copy} />
      {view.hasAccountNote ? (
        <Alert severity="info" role="status">
          {copy.hasAccount}
        </Alert>
      ) : null}
      {view.notice ? <Alert severity="error">{view.notice}</Alert> : null}
      {view.busyLabel ? <BusyLine label={view.busyLabel} /> : null}
      {view.resolving ? null : renderStep(flowApi.step, { kind, graphqlUrl, copy, captchaCopy: captcha, flowApi, back: view.back })}
    </Stack>
  );
}
