import { Box, Button, Stack, Typography } from '@mui/material';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import { useTranslation } from '../../../i18n/useTranslation';
import { nudge } from './motion';

interface StepperNoticeProps {
  /** Fields on this step still failing after a blocked Next (0 = none). */
  count: number;
  signal: number;
  onShow: () => void;
  /** Create Pod is held because the price does not cover the costs (last step only). */
  publishBlocked: boolean;
  /** The step where the price is set, named on its button. */
  priceStepName: string;
  onFixPrice: () => void;
}

/** The footer's notice for the stepper: the details a blocked Next is waiting
 * on, else — on the last step — why Create Pod is greyed out, else nothing. */
export function StepperNotice({ count, signal, onShow, publishBlocked, priceStepName, onFixPrice }: Readonly<StepperNoticeProps>) {
  const { t } = useTranslation();
  if (count > 0) {
    return (
      <StepBlockedNotice
        testId="create-pod-step-blocked"
        message={t('mweb.createPod.stepBlocked', { count })}
        actionLabel={t('mweb.createPod.stepBlockedShow')}
        onAction={onShow}
        signal={signal}
      />
    );
  }
  if (!publishBlocked) return null;
  return (
    <StepBlockedNotice
      testId="create-pod-publish-blocked"
      message={t('mweb.createPod.publishBlocked')}
      actionLabel={t('mweb.createPod.stepGoBack', { vars: { step: priceStepName } })}
      onAction={onFixPrice}
      signal={0}
    />
  );
}

interface Props {
  /** What is in the way, in a sentence. */
  message: string;
  /** The button that takes the host to it. */
  actionLabel: string;
  onAction: () => void;
  /** Changes each time Next is pressed while blocked: re-announces and nudges. */
  signal: number;
  testId: string;
}

/** One line above the footer's buttons saying why the step cannot go on yet,
 * with a button to the fix. It sits by the Next the host just pressed, so it is
 * seen without scrolling; it is a live alert, so a screen reader hears it, and
 * it nudges once on each blocked press. Error ink on the paper, never on a red
 * fill, so it keeps AA contrast in both modes. Native twin: StepBlockedNotice. */
export default function StepBlockedNotice({ message, actionLabel, onAction, signal, testId }: Readonly<Props>) {
  return (
    <Box
      key={signal}
      data-testid={testId}
      sx={(theme) => ({ animation: signal > 1 ? `${nudge} ${theme.transitions.duration.complex}ms ease-out` : 'none' })}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', minHeight: 44 }}>
        <ErrorOutlineRoundedIcon aria-hidden sx={{ color: 'error.main', fontSize: 20, flexShrink: 0 }} />
        <Typography role="alert" variant="body2" sx={{ flex: '1 1 160px', minWidth: 0, fontWeight: 600, color: 'error.main' }}>
          {message}
        </Typography>
        <Button data-testid={`${testId}-action`} size="small" onClick={onAction} sx={{ flexShrink: 0, ml: 'auto', minHeight: 44, fontWeight: 700 }}>
          {actionLabel}
        </Button>
      </Stack>
    </Box>
  );
}
