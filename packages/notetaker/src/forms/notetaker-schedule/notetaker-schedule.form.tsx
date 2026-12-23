import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Dialog, DialogContent, DialogTitle, Stack } from '@mui/material';
import { FormDialogActions } from '@duncit/dialogs';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import ConsentField from './ConsentField';
import ScheduleWhenFields from './ScheduleWhenFields';
import {
  NOTETAKER_LANGUAGES,
  makeNotetakerScheduleSchema,
  notetakerScheduleDefaults,
  type NotetakerScheduleFormProps,
  type NotetakerScheduleFormValues,
} from './notetaker-schedule.types';

const TITLE_ID = 'notetaker-schedule-title';

/** Send the note taker to a Google Meet, now or at a time. */
export default function NotetakerScheduleForm({ open, initial, aboutLabel, submitting, onClose, onSubmit }: Readonly<NotetakerScheduleFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeNotetakerScheduleSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<NotetakerScheduleFormValues>({
    defaultValues: { ...notetakerScheduleDefaults, ...initial },
    resolver: zodResolver(schema) as unknown as Resolver<NotetakerScheduleFormValues>,
  });

  useEffect(() => {
    if (open) reset({ ...notetakerScheduleDefaults, ...initial });
  }, [open, initial, reset]);

  const languages = useMemo(
    () => [{ value: '', label: t('notetaker.language.default') }, ...NOTETAKER_LANGUAGES.map((value) => ({ value, label: t(`notetaker.language.${value}`) }))],
    [t],
  );

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={TITLE_ID}>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="notetaker-schedule-form">
        <DialogTitle id={TITLE_ID}>{t('notetaker.schedule.title')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {aboutLabel && <Alert severity="info">{t('notetaker.schedule.about', { vars: { label: aboutLabel } })}</Alert>}
            <RhfTextField control={control} name="title" required label={t('notetaker.schedule.titleLabel')} />
            <RhfTextField control={control} name="meeting_url" required type="url" label={t('notetaker.schedule.meetUrl')} hint={t('notetaker.schedule.meetUrlHint')} />
            <ScheduleWhenFields control={control} />
            <RhfSelect control={control} name="language" options={languages} label={t('notetaker.schedule.language')} />
            <ConsentField control={control} />
          </Stack>
        </DialogContent>
        <FormDialogActions onCancel={onClose} submitting={submitting} submitLabel={t('notetaker.schedule.submit')} />
      </form>
    </Dialog>
  );
}
