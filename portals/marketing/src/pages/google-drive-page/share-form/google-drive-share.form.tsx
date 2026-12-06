import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MenuItem, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { SHARE_ROLE_LABEL, SHARE_ROLES, SHARE_TYPE_LABEL, SHARE_TYPES } from '../copy';
import { shareSchema, type ShareFormProps, type ShareFormValues } from './google-drive-share.types';

export { blankShareValues, shareSchema, toShareInput } from './google-drive-share.types';

/**
 * Giving access to a Drive file or folder: a person or group by address, a
 * whole domain, or anyone with the link (never as editor), as viewer,
 * commenter or editor — with an optional note when Google tells them.
 */
export default function GoogleDriveShareForm({ defaultValues, busy, onSubmit }: Readonly<ShareFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => shareSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<ShareFormValues>({ defaultValues, resolver: zodResolver(schema), mode: 'onChange' });
  const type = useWatch({ control, name: 'type' });
  const notifyThem = useWatch({ control, name: 'notify' });
  const byAddress = type === 'USER' || type === 'GROUP';
  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values)) reset(defaultValues);
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.googleDrive.shareFormLabel')} data-testid="drive-share-form">
      <Stack spacing={2}>
        <Typography variant="subtitle2" component="h3">
          {t('marketing.googleDrive.shareTitle')}
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <RhfTextField control={control} name="type" select label={t('marketing.googleDrive.shareType')} disabled={busy} required>
            {SHARE_TYPES.map((option) => (
              <MenuItem key={option} value={option}>
                {t(SHARE_TYPE_LABEL[option])}
              </MenuItem>
            ))}
          </RhfTextField>
          <RhfTextField control={control} name="role" select label={t('marketing.googleDrive.shareRole')} disabled={busy} required>
            {SHARE_ROLES.map((option) => (
              <MenuItem key={option} value={option}>
                {t(SHARE_ROLE_LABEL[option])}
              </MenuItem>
            ))}
          </RhfTextField>
        </Stack>
        {byAddress && <RhfTextField control={control} name="email" type="email" label={t('marketing.googleDrive.shareEmail')} disabled={busy} required />}
        {type === 'DOMAIN' && <RhfTextField control={control} name="domain" label={t('marketing.googleDrive.shareDomain')} hint={t('marketing.googleDrive.shareDomainHint')} disabled={busy} required />}
        {type === 'ANYONE' && (
          <Typography variant="caption" sx={{ color: 'warning.main' }}>
            {t('marketing.googleDrive.shareAnyoneHint')}
          </Typography>
        )}
        {byAddress && <RhfSwitch control={control} name="notify" label={t('marketing.googleDrive.shareNotify')} disabled={busy} />}
        {byAddress && notifyThem && <RhfTextField control={control} name="message" label={t('marketing.googleDrive.shareMessage')} multiline minRows={2} disabled={busy} />}
        <DuncitButton type="submit" variant="contained" loading={busy} sx={{ alignSelf: 'flex-end' }} data-testid="drive-share-submit">
          {t('marketing.googleDrive.share')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
