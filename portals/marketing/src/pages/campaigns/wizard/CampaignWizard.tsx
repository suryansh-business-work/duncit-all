import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Box, Stack, Step, StepButton, Stepper, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { DuncitButton } from '@duncit/buttons';
import { BackHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useLeaveGuard } from './useLeaveGuard';
import { useWizardStep } from './useWizardStep';

export interface WizardStep {
  /** What the address says for it. */
  key: string;
  label: string;
  content: ReactNode;
  /** Whether it may be left forwards; what is missing is said on the step itself. */
  check: () => boolean | Promise<boolean>;
}

interface Props {
  title: string;
  subtitle: string;
  /** The list this campaign belongs to. */
  backTo: string;
  /** What the way back to it is called; a list of campaigns unless it says otherwise. */
  backLabel?: string;
  steps: readonly WizardStep[];
  /** Every step can be opened from the start: a saved campaign has them all. */
  openAll: boolean;
  /** Something here is nowhere else yet. */
  dirty: boolean;
  busy: boolean;
  /** What the last attempt failed with. */
  errorMessage: string | null;
  /** The last step's button. */
  submitLabel: string;
  submitIcon?: ReactNode;
  /** Every step has been checked by the time this is called. */
  onSubmit: () => void | Promise<void>;
  /** A quieter way out, beside Next: saving a draft. */
  renderSecondary?: (stepKey: string) => ReactNode;
}

const PANEL_ID = 'campaign-step-panel';
const tabId = (key: string) => `campaign-step-tab-${key}`;

/** The first step something is missing on, or -1. Asked in order, so the first one is the one shown. */
async function firstMissing(steps: readonly WizardStep[], from = 0): Promise<number> {
  if (from === steps.length) return -1;
  return (await steps[from].check()) ? firstMissing(steps, from + 1) : from;
}

/**
 * The frame every channel's wizard stands in: the steps across the top, one of
 * them below, and the way back and forward. It keeps the step in the address,
 * opens the next only once this one is complete, and asks before work is lost.
 */
export default function CampaignWizard(props: Readonly<Props>) {
  const { title, subtitle, backTo, backLabel, steps, openAll, dirty, busy, errorMessage, submitLabel, submitIcon, onSubmit, renderSecondary } = props;
  const { t } = useTranslation();
  const keys = useMemo(() => steps.map((step) => step.key), [steps]);
  const { index, reached, go } = useWizardStep(keys, openAll ? steps.length : 1);
  const leave = useLeaveGuard(dirty);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(index);
  const [checking, setChecking] = useState(false);
  const step = steps[index];
  const last = index === steps.length - 1;

  // A new step is announced and read from its heading; the page's own first step is not.
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    heading.current?.focus();
  }, [index]);

  const whileChecking = async (work: () => Promise<void>) => {
    setChecking(true);
    try {
      await work();
    } finally {
      setChecking(false);
    }
  };
  const next = () =>
    whileChecking(async () => {
      if (await step.check()) go(index + 1);
    });
  const submit = () =>
    whileChecking(async () => {
      const missing = await firstMissing(steps);
      if (missing === -1) await onSubmit();
      else go(missing);
    });

  return (
    <Stack spacing={2} data-testid="campaign-wizard">
      <BackHeader title={title} eyebrow={subtitle} eyebrowWeight={400} onBack={() => leave(backTo)} backAriaLabel={backLabel ?? t('marketing.campaigns.backToList')} />
      <Stepper nonLinear activeStep={index} alternativeLabel>
        {steps.map((one, position) => (
          <Step key={one.key} completed={position < reached} disabled={position > reached}>
            {/* Material draws a bar of step buttons as tabs, so the step below is their panel. */}
            <StepButton id={tabId(one.key)} aria-controls={PANEL_ID} onClick={() => go(position)}>
              {one.label}
            </StepButton>
          </Step>
        ))}
      </Stepper>
      <Box role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(step.key)} data-testid={`campaign-step-${step.key}`}>
        <Typography ref={heading} tabIndex={-1} variant="h6" component="h2" sx={{ mb: 1.5 }}>
          {step.label}
        </Typography>
        {step.content}
      </Box>
      {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
      <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {index > 0 && (
          <DuncitButton startIcon={<ArrowBackIcon />} disabled={busy} onClick={() => go(index - 1)}>
            {t('marketing.crmAudience.back')}
          </DuncitButton>
        )}
        {renderSecondary?.(step.key)}
        {last ? (
          <DuncitButton variant="contained" startIcon={submitIcon} loading={busy || checking} onClick={submit}>
            {submitLabel}
          </DuncitButton>
        ) : (
          <DuncitButton variant="contained" endIcon={<ArrowForwardIcon />} loading={checking} disabled={busy} onClick={next}>
            {t('marketing.crmAudience.next')}
          </DuncitButton>
        )}
      </Stack>
    </Stack>
  );
}
