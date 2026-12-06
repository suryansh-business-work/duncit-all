import { Breadcrumbs, Link, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { TrailStep } from './listing';

interface Props {
  /** Where browsing started: My Drive, Shared with me, a Shared Drive. */
  rootLabel: string;
  trail: TrailStep[];
  /** Go back up: -1 is the start, otherwise the step's index. */
  onGo: (index: number) => void;
}

/** The folders opened on the way down; each one goes back to it. */
export default function DriveTrail({ rootLabel, trail, onGo }: Readonly<Props>) {
  const { t } = useTranslation();
  const steps = [{ id: 'root', name: rootLabel }, ...trail];
  return (
    <Breadcrumbs aria-label={t('marketing.googleDrive.trail')} data-testid="drive-trail">
      {steps.map((step, index) =>
        index === steps.length - 1 ? (
          <Typography key={step.id} variant="body2" aria-current="page">
            {step.name}
          </Typography>
        ) : (
          <Link key={step.id} component="button" type="button" variant="body2" onClick={() => onGo(index - 1)} data-testid={`drive-trail-${index}`}>
            {step.name}
          </Link>
        ),
      )}
    </Breadcrumbs>
  );
}
