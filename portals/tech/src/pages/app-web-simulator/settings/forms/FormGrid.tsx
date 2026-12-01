import type { FormEventHandler, ReactNode } from 'react';
import { Grid } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  onSubmit: FormEventHandler<HTMLFormElement>;
  submitLabel: string;
  busy: boolean;
  /** Draws a Cancel button; a form that is a page of its own has none. */
  onCancel?: () => void;
  children: ReactNode;
}

/** The frame of every form here: its fields in a grid, then Cancel and Save. */
export default function FormGrid({ onSubmit, submitLabel, busy, onCancel, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Grid container spacing={2} component="form" noValidate onSubmit={onSubmit}>
      {children}
      <FormActionsRow
        submitLabel={submitLabel}
        busy={busy}
        secondaryAction={
          onCancel && (
            <DuncitButton onClick={onCancel} disabled={busy}>
              {t('shell.common.cancel')}
            </DuncitButton>
          )
        }
      />
    </Grid>
  );
}

/** One field's place in the grid: the whole row on a phone, half of it from there. */
export function Cell({ wide, children }: Readonly<{ wide?: boolean; children: ReactNode }>) {
  return <Grid size={wide ? 12 : { xs: 12, sm: 6 }}>{children}</Grid>;
}
