import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, InputAdornment, Stack } from '@mui/material';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { liveLinkUnlockDefaults, makeLiveLinkUnlockSchema, type LiveLinkUnlockValues } from './live-unlock.types';

interface Props {
  busy: boolean;
  apiError?: string | null;
  onSubmit: (values: LiveLinkUnlockValues) => void;
}

/** The link's password; often typed at a TV with a remote, so the text is large. */
export default function LiveUnlockForm({ busy, apiError = null, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const schema = useMemo(() => makeLiveLinkUnlockSchema(t), [t]);
  const { control, handleSubmit } = useForm<LiveLinkUnlockValues>({ resolver: zodResolver(schema), defaultValues: liveLinkUnlockDefaults, mode: 'onTouched' });

  return (
    <Stack spacing={2.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="live-unlock-form">
      {apiError && (
        <Alert severity="error" data-testid="live-unlock-error">
          {apiError}
        </Alert>
      )}
      <RhfTextField
        control={control}
        name="password"
        type={show ? 'text' : 'password'}
        label={t('admin.liveUsers.unlock.password')}
        autoComplete="current-password"
        required
        fullWidth
        sx={{ '& .MuiInputBase-input': { typography: 'h6' } }}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <DuncitIconButton
                  onClick={() => setShow((value) => !value)}
                  aria-label={t(show ? 'admin.liveUsers.share.hidePassword' : 'admin.liveUsers.share.showPassword')}
                  aria-pressed={show}
                  data-testid="live-unlock-toggle"
                >
                  {show ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
                </DuncitIconButton>
              </InputAdornment>
            ),
          },
          htmlInput: { 'data-testid': 'live-unlock-password' },
        }}
      />
      <DuncitButton type="submit" variant="contained" size="large" loading={busy} endIcon={<LockOpenIcon />} data-testid="live-unlock-submit">
        {t('admin.liveUsers.unlock.submit')}
      </DuncitButton>
    </Stack>
  );
}
