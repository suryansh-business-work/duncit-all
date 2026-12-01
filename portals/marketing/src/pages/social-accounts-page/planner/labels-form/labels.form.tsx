import { useId, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import ChipsField from '../ChipsField';
import { BLANK_LABELS, labelsFormSchema, labelsOfPosts, type LabelsFormProps, type LabelsFormValues } from './labels.types';

/** Adds labels to one or several posts and takes others off, leaving the rest as they are. */
export default function LabelsForm({ posts, options, onCancel, onSubmit }: Readonly<LabelsFormProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  const schema = useMemo(() => labelsFormSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<LabelsFormValues, unknown, LabelsFormValues>({
    defaultValues: BLANK_LABELS,
    resolver: zodResolver(schema) as unknown as Resolver<LabelsFormValues, unknown, LabelsFormValues>,
  });
  const busy = formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(values));

  return (
    <Dialog open onClose={busy ? undefined : onCancel} fullWidth maxWidth="sm" aria-labelledby={titleId}>
      <form noValidate onSubmit={save} data-testid="planner-labels-form">
        <DialogTitle id={titleId}>{t('marketing.planner.labelsTitle', { count: posts.length })}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <ChipsField control={control} name="add" label={t('marketing.planner.labelsAdd')} hint={t('marketing.planner.labelsAddHint')} options={options} testId="planner-labels-add" />
            <ChipsField
              control={control}
              name="remove"
              label={t('marketing.planner.labelsRemove')}
              hint={t('marketing.planner.labelsRemoveHint')}
              options={labelsOfPosts(posts)}
              closed
              testId="planner-labels-remove"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy} data-testid="planner-labels-save">
            {t('shell.common.save')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
