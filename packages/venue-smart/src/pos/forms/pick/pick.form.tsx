import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfSelect } from '@duncit/forms';
import FormButtons from '../../shared/FormButtons';
import { makePickSchema, type PickOption, type PickValues } from './pick.types';

interface Props {
  body?: string;
  label: string;
  options: readonly PickOption[];
  /** The value it opens on ('' for none). */
  initial: string;
  /** '' is a real answer (no table). */
  allowNone: boolean;
  requiredMessage: string;
  submitLabel: string;
  testId: string;
  onSubmit: (values: PickValues) => Promise<void>;
  onCancel: () => void;
}

/** Pick one from a short list, then the one button. */
export default function PickForm({ body, label, options, initial, allowNone, requiredMessage, submitLabel, testId, onSubmit, onCancel }: Readonly<Props>) {
  const schema = useMemo(() => makePickSchema(allowNone, requiredMessage), [allowNone, requiredMessage]);
  const { control, handleSubmit, formState } = useForm<PickValues>({ resolver: zodResolver(schema), defaultValues: { value: initial } });
  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid={`${testId}-form`}>
      {body ? <Typography variant="body2">{body}</Typography> : null}
      <RhfSelect control={control} name="value" label={label} options={options} />
      <FormButtons submitLabel={submitLabel} busy={formState.isSubmitting} onCancel={onCancel} testId={testId} />
    </Stack>
  );
}
