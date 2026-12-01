import { useMemo } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, AlertTitle, DialogActions, Stack, Typography } from '@mui/material';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import { DuncitButton } from '@duncit/buttons';
import { RhfSelect, RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORM_LABEL } from '../../../social-accounts-page/copy';
import FilesField from './FilesField';
import { followerFileInput, followerFileSchema, type FollowerFileFormProps, type FollowerFileValues } from './follower-file.types';

/** Which account the people follow, the files they are in, and whether that is all of them. */
export default function FollowerFileForm({ accounts, accountId, busy, serverError, onSubmit, onCancel }: Readonly<FollowerFileFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => followerFileSchema(t), [t]);
  const { control, handleSubmit } = useForm<FollowerFileValues, unknown, FollowerFileValues>({
    defaultValues: { account_id: accountId, files: null, whole_list: false },
    resolver: zodResolver(schema) as unknown as Resolver<FollowerFileValues, unknown, FollowerFileValues>,
    mode: 'onChange',
  });
  const chosen = useWatch({ control, name: 'account_id' });
  const instagram = accounts.find((account) => account.id === chosen)?.platform === 'INSTAGRAM';
  const options = accounts.map((account) => ({ value: account.id, label: [account.name, t(PLATFORM_LABEL[account.platform])].filter(Boolean).join(' · ') }));

  return (
    <form noValidate onSubmit={handleSubmit((values) => onSubmit(followerFileInput(values)))} data-testid="follower-file-form">
      <Stack spacing={2} sx={{ pt: 1 }}>
        <RhfSelect control={control} name="account_id" label={t('marketing.followers.fileAccount')} options={options} disabled={busy} />
        {instagram && (
          <Alert severity="info" data-testid="follower-file-how">
            <AlertTitle>{t('marketing.followers.fileHowTitle')}</AlertTitle>
            <Stack component="ol" spacing={0.5} sx={{ m: 0, pl: 2 }}>
              {['marketing.followers.fileHow1', 'marketing.followers.fileHow2', 'marketing.followers.fileHow3'].map((key) => (
                <Typography key={key} component="li" variant="body2">
                  {t(key)}
                </Typography>
              ))}
            </Stack>
          </Alert>
        )}
        <Controller
          control={control}
          name="files"
          render={({ field, fieldState }) => <FilesField value={field.value} onChange={field.onChange} error={fieldState.error?.message} disabled={busy} />}
        />
        <RhfSwitch control={control} name="whole_list" label={t('marketing.followers.fileWhole')} hint={t('marketing.followers.fileWholeHint')} disabled={busy} />
        {serverError && (
          <Alert severity="error" data-testid="follower-file-error">
            {serverError}
          </Alert>
        )}
      </Stack>
      <DialogActions sx={{ px: 0, pb: 0 }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" startIcon={<PlaylistAddIcon />} loading={busy} data-testid="follower-file-submit">
          {t('marketing.followers.fileAdd')}
        </DuncitButton>
      </DialogActions>
    </form>
  );
}
