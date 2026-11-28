import type { ReactNode } from 'react';
import { FormProvider, type FieldValues, type UseFormReturn } from 'react-hook-form';
import { Stack } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';

interface Props<V extends FieldValues, O> {
  methods: UseFormReturn<V, unknown, O>;
  /** Resolves true once saved. */
  onSubmit: (values: O) => Promise<boolean>;
  /** Prefixes the form and its Save button (`-save`). */
  testId: string;
  children: ReactNode;
}

/** A settings page's form: its fields, then one Save button on the right. There is nothing to cancel back to. */
export default function SaveFormShell<V extends FieldValues, O>({ methods, onSubmit, testId, children }: Readonly<Props<V, O>>) {
  const { t } = useTranslation();
  const { handleSubmit, formState } = methods;
  return (
    <FormProvider {...methods}>
      <Stack
        spacing={3}
        component="form"
        noValidate
        onSubmit={handleSubmit(async (values) => {
          await onSubmit(values);
        })}
        data-testid={testId}
      >
        {children}
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} disabled={formState.isSubmitting} data-testid={`${testId}-save`}>
            {t('hrOps.common.save')}
          </DuncitButton>
        </Stack>
      </Stack>
    </FormProvider>
  );
}
