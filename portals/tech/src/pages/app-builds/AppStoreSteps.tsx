import { Box, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { useTranslation } from '@duncit/shell';
import type { AppStoreSubmitStep, AppStoreSubmitStepKey, AppStoreSubmitStepStatus } from './queries';

const STEP_KEY: Record<AppStoreSubmitStepKey, string> = {
  VERSION: 'tech.appBuilds.appStoreStepVersion',
  BUILD: 'tech.appBuilds.appStoreStepBuild',
  LISTING: 'tech.appBuilds.appStoreStepListing',
  REVIEW: 'tech.appBuilds.appStoreStepReview',
};

/** The word a screen reader gets for the icon beside each step. */
const STATUS_KEY: Record<AppStoreSubmitStepStatus, string> = {
  DONE: 'tech.appBuilds.appStoreStepDone',
  PENDING: 'tech.appBuilds.appStoreStepPending',
  FAILED: 'tech.appBuilds.appStoreStepFailed',
};

const ICON = { DONE: CheckCircleIcon, PENDING: RadioButtonUncheckedIcon, FAILED: ErrorIcon };
const COLOR = { DONE: 'success.main', PENDING: 'text.disabled', FAILED: 'error.main' };

/** One part of an App Review push: done, still to do, or refused with Apple's words. */
const Step = ({ step }: Readonly<{ step: AppStoreSubmitStep }>) => {
  const { t } = useTranslation();
  const Icon = ICON[step.status];
  return (
    <Box component="li">
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <Icon sx={{ fontSize: 'body2.fontSize', color: COLOR[step.status] }} titleAccess={t(STATUS_KEY[step.status])} />
        <Typography variant="caption">{t(STEP_KEY[step.key])}</Typography>
      </Stack>
      {step.detail && (
        <Typography variant="caption" sx={{ color: 'error.main', display: 'block', pl: 2.5 }}>
          {step.detail}
        </Typography>
      )}
    </Box>
  );
};

/** What an App Review push has really done. Nothing to show for a TestFlight push. */
export default function AppStoreSteps({ steps }: Readonly<{ steps: AppStoreSubmitStep[] }>) {
  if (steps.length === 0) return null;
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="app-store-submit-steps">
      {steps.map((step) => (
        <Step key={step.key} step={step} />
      ))}
    </Box>
  );
}
