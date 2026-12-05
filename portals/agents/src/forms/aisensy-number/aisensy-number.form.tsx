import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import {
  aisensyNumberDefaults,
  aisensyNumberValuesOf,
  makeAisensyNumberSchema,
  type AisensyNumberFormProps,
  type AisensyNumberFormValues,
} from './aisensy-number.types';

const TITLE_ID = 'agents-aisensy-number-title';

/**
 * Add or edit an AiSensy number. The keys are write-only: their boxes start empty, say whether a key is
 * saved, and a blank box keeps the stored one.
 */
export default function AisensyNumberForm({ open, number, submitting, onClose, onSubmit }: Readonly<AisensyNumberFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeAisensyNumberSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<AisensyNumberFormValues, unknown, AisensyNumberFormValues>({
    defaultValues: aisensyNumberDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<AisensyNumberFormValues, unknown, AisensyNumberFormValues>,
  });

  useEffect(() => {
    if (open) reset(number ? aisensyNumberValuesOf(number) : aisensyNumberDefaults);
  }, [open, number, reset]);

  const keyHint = (saved: boolean | undefined) => (saved ? t('agents.whatsappBots.numberForm.keySaved') : t('agents.whatsappBots.numberForm.keyMissing'));

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={TITLE_ID}>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="agents-aisensy-number-form">
        <DialogTitle id={TITLE_ID}>{number ? t('agents.whatsappBots.numberForm.editTitle') : t('agents.whatsappBots.numberForm.addTitle')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <RhfTextField control={control} name="label" required label={t('agents.whatsappBots.numberForm.label')} hint={t('agents.whatsappBots.numberForm.labelHint')} />
            <RhfTextField control={control} name="phone" type="tel" label={t('agents.whatsappBots.numberForm.phone')} hint={t('agents.whatsappBots.numberForm.phoneHint')} />
            <RhfTextField control={control} name="project_id" label={t('agents.whatsappBots.numberForm.projectId')} hint={t('agents.whatsappBots.numberForm.projectIdHint')} />
            <RhfTextField
              control={control}
              name="project_api_key"
              type="password"
              autoComplete="new-password"
              label={t('agents.whatsappBots.numberForm.projectKey')}
              hint={keyHint(number?.has_project_key)}
            />
            <RhfTextField control={control} name="api_key" type="password" autoComplete="new-password" label={t('agents.whatsappBots.numberForm.apiKey')} hint={keyHint(number?.has_api_key)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose} disabled={submitting}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
            {t('shell.common.save')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
