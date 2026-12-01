import type { ReactNode } from 'react';
import type { Path } from 'react-hook-form';
import { Stack } from '@mui/material';
import type { WizardStep } from '../../wizard/CampaignWizard';
import type { ReviewRow } from '../../wizard/ReviewStep';
import type { ShownValues } from './app-schema';
import EndCard from './EndCard';
import { useAppForm } from './useAppForm';

interface ReviewOptions {
  rows: readonly ReviewRow[];
  estimates: readonly ReviewRow[];
  preview: ReactNode;
}

/** When it stops is said on the last step. */
const places = () => ({ ends_at: { field: 'ends_at', step: 'review' } });

/** The form of a popup or a status: an app campaign's, whose last step also says when it stops. Neither makes a sound, so neither waits for quiet hours. */
export function useShownForm<V extends ShownValues>(args: Parameters<typeof useAppForm<V>>[0]) {
  const form = useAppForm<V>({ ...args, places });
  const { control, complete, reviewStep } = form;

  const review = ({ preview, ...options }: ReviewOptions): WizardStep => {
    const step = reviewStep({
      ...options,
      quiet: false,
      preview: (
        <Stack spacing={2}>
          <EndCard control={control} />
          {preview}
        </Stack>
      ),
    });
    // Both are asked, so everything that is wrong is said at once.
    const check = async () => [await step.check(), await complete('ends_at' as Path<V>)].every(Boolean);
    return { ...step, check };
  };

  return { ...form, review };
}
