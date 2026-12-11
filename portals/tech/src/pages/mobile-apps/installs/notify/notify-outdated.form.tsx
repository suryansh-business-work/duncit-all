import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { NOTIFY_LIMITS, notifyOutdatedSchema, type NotifyOutdatedValues } from './notify-outdated.types';

interface Props {
  initial: NotifyOutdatedValues;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (values: NotifyOutdatedValues) => void;
}

/** The update notice's title and text, filled in for the app and its live version; both can be changed before sending. */
export default function NotifyOutdatedForm({ initial, busy, onCancel, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const messages = {
    required: t('techMobile.notifyRequired'),
    tooLong: (max: number) => t('techMobile.notifyTooLong', { vars: { max: String(max) } }),
  };
  const { control, handleSubmit } = useForm<NotifyOutdatedValues, unknown, NotifyOutdatedValues>({
    defaultValues: initial,
    resolver: zodResolver(notifyOutdatedSchema(messages)) as unknown as Resolver<NotifyOutdatedValues, unknown, NotifyOutdatedValues>,
    mode: 'onBlur',
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate data-testid="notify-outdated-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <RhfTextField
          control={control}
          name="title"
          label={t('techMobile.notifyTitleLabel')}
          hint={t('techMobile.notifyLimitHint', { vars: { max: String(NOTIFY_LIMITS.title) } })}
          required
        />
        <RhfTextField
          control={control}
          name="body"
          label={t('techMobile.notifyBodyLabel')}
          hint={t('techMobile.notifyLimitHint', { vars: { max: String(NOTIFY_LIMITS.body) } })}
          multiline
          minRows={3}
          required
        />
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton variant="text" onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" loading={busy}>
            {t('techMobile.notifySend')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
