import { useMemo, useState, type FormEvent } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { makeGigJobSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { GIG_FORM_STEPS, gigFormStepMoves, gigJobFormOptions, type GigJobFormValues } from '@duncit/utils';
import { fireAndForget } from '@duncit/logs';
import { useGigSurface } from '../../GigSurfaceProvider';
import GigFormProgress from '../GigFormProgress';
import GigContactFields from './GigContactFields';
import GigFormDock from './GigFormDock';
import GigWhatFields from './GigWhatFields';
import GigWhenWhereFields from './GigWhenWhereFields';
import type { GigJobFormProps } from './gig-job.types';

const LAST = GIG_FORM_STEPS.length - 1;

/** Post or edit a gig in three steps: what is needed, when and where, and who to call. */
export default function GigJobForm({
  initialValues,
  categories,
  posterRoles,
  editing,
  busy,
  errorMessage,
  onSubmit,
  onCancel,
}: Readonly<GigJobFormProps>) {
  const { t } = useTranslation();
  const { logger } = useGigSurface();
  const [step, setStep] = useState(0);
  const schema = useMemo(() => makeGigJobSchema(t), [t]);
  const { control, handleSubmit, getValues, setValue, trigger } = useForm<GigJobFormValues>(
    gigJobFormOptions<Resolver<GigJobFormValues>>(initialValues, zodResolver(schema)),
  );

  const { next, showRefused } = gigFormStepMoves(step, setStep, (fields) => trigger(fields, { shouldFocus: true }));
  // Enter, or the dock's button: before the last step it only moves on.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const run = step < LAST ? next() : handleSubmit(onSubmit, showRefused)(event);
    fireAndForget(run, logger, 'gig-editor', 'submit');
  };

  return (
    <form noValidate onSubmit={submit} data-testid="gig-job-form">
      <Stack spacing={2.5}>
        <GigFormProgress step={step} />
        {errorMessage && (
          <Alert severity="error" data-testid="gig-form-error">
            {errorMessage}
          </Alert>
        )}
        {step === 0 && (
          <GigWhatFields
            control={control}
            categories={categories}
            posterRoles={posterRoles}
            getValues={getValues}
            setValue={setValue}
          />
        )}
        {step === 1 && <GigWhenWhereFields control={control} />}
        {step === LAST && <GigContactFields control={control} />}
        <GigFormDock step={step} editing={editing} busy={busy} onCancel={onCancel} onPrevious={() => setStep(step - 1)} />
      </Stack>
    </form>
  );
}
