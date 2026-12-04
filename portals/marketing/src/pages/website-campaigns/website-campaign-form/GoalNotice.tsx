import { useFormState } from 'react-hook-form';
import { Alert } from '@mui/material';
import type { CampaignFormValues } from './website-campaign.types';

/** What the goal still misses, said where it is added: the goal is picked in Basics, the button or form it counts is added here. */
export default function GoalNotice() {
  const { errors } = useFormState<CampaignFormValues>({ name: 'goal' });
  const message = errors.goal?.message;
  if (!message) return null;
  return (
    <Alert severity="error" role="alert" data-testid="goal-notice">
      {message}
    </Alert>
  );
}
