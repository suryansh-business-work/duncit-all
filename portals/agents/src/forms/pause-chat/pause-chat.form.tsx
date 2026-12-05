import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material';
import { MAX_TAKEOVER_HOURS } from '@duncit/automation-builder';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { buildPauseChatSchema, pauseChatDefaults, PAUSE_HOURS_MIN, PAUSE_REASON_MAX, type PauseChatFormProps, type PauseChatFormValues } from './pause-chat.types';

const TITLE_ID = 'agents-pause-chat-title';

/** "Pause bots in this chat": how many hours every bot stays quiet with this person, and why. */
export default function PauseChatForm({ open, contact, submitting, onClose, onSubmit }: Readonly<PauseChatFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildPauseChatSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<PauseChatFormValues, unknown, PauseChatFormValues>({
    defaultValues: pauseChatDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<PauseChatFormValues, unknown, PauseChatFormValues>,
  });

  useEffect(() => {
    if (open) reset(pauseChatDefaults);
  }, [open, reset]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={TITLE_ID}>
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values))} data-testid="agents-pause-chat-form">
        <DialogTitle id={TITLE_ID}>{t('agents.whatsappBots.pause.title', { vars: { contact } })}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <DialogContentText>{t('agents.whatsappBots.pause.intro')}</DialogContentText>
            <RhfTextField
              control={control}
              name="hours"
              type="number"
              required
              label={t('agents.whatsappBots.pause.hours')}
              hint={t('agents.whatsappBots.pause.hoursHint', { vars: { min: PAUSE_HOURS_MIN, max: MAX_TAKEOVER_HOURS } })}
              slotProps={{ htmlInput: { min: PAUSE_HOURS_MIN, max: MAX_TAKEOVER_HOURS, step: 1 } }}
            />
            <RhfTextField
              control={control}
              name="reason"
              multiline
              minRows={2}
              label={t('agents.whatsappBots.pause.reason')}
              hint={t('agents.whatsappBots.pause.reasonHint', { vars: { max: PAUSE_REASON_MAX } })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <DuncitButton onClick={onClose} disabled={submitting}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={submitting} disabled={submitting}>
            {t('agents.whatsappBots.pause.submit')}
          </DuncitButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
