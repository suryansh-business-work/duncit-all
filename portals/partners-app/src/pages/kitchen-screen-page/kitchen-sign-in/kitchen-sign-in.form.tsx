import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, InputAdornment, Stack } from '@mui/material';
import AlternateEmailIcon from '@mui/icons-material/AlternateEmail';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LoginIcon from '@mui/icons-material/Login';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { kitchenSignInDefaults, makeKitchenSignInSchema, type KitchenSignInValues } from './kitchen-sign-in.types';

interface Props {
  busy: boolean;
  /** Why the last attempt failed (a wrong password, too many tries), kept above the boxes. */
  apiError?: string | null;
  onSubmit: (values: KitchenSignInValues) => void;
}

/** Large type everywhere: this form is filled in standing at a kitchen TV, often with a remote. */
const BIG_INPUT = { '& .MuiInputBase-input': { typography: 'h5', py: 2 }, '& .MuiInputLabel-root': { typography: 'h6' } };

/** The e-mail and the password the owner set for this screen's role. */
export default function KitchenSignInForm({ busy, apiError = null, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const schema = useMemo(() => makeKitchenSignInSchema(t), [t]);
  const { control, handleSubmit } = useForm<KitchenSignInValues>({
    resolver: zodResolver(schema),
    defaultValues: kitchenSignInDefaults,
    mode: 'onTouched',
  });

  return (
    <Stack spacing={3} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="kitchen-sign-in-form">
      {apiError && (
        <Alert severity="error" sx={{ typography: 'h6' }} data-testid="kitchen-sign-in-error">
          {apiError}
        </Alert>
      )}
      <RhfTextField
        control={control}
        name="email"
        type="email"
        label={t('venueFoodOwner.kitchen.email')}
        autoComplete="username"
        required
        fullWidth
        sx={BIG_INPUT}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <AlternateEmailIcon />
              </InputAdornment>
            ),
          },
          htmlInput: { 'data-testid': 'kitchen-sign-in-email' },
        }}
      />
      <RhfTextField
        control={control}
        name="password"
        type={show ? 'text' : 'password'}
        label={t('venueFoodOwner.kitchen.password')}
        autoComplete="current-password"
        required
        fullWidth
        sx={BIG_INPUT}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <LockOutlinedIcon />
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <DuncitIconButton
                  onClick={() => setShow((value) => !value)}
                  aria-label={show ? t('venueFoodOwner.board.hidePassword') : t('venueFoodOwner.board.showPassword')}
                  aria-pressed={show}
                  size="large"
                  data-testid="kitchen-sign-in-toggle-password"
                >
                  {show ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
                </DuncitIconButton>
              </InputAdornment>
            ),
          },
          htmlInput: { 'data-testid': 'kitchen-sign-in-password' },
        }}
      />
      <DuncitButton
        type="submit"
        variant="contained"
        size="large"
        fullWidth
        loading={busy}
        endIcon={<LoginIcon />}
        sx={{ typography: 'h5', py: 2 }}
        data-testid="kitchen-sign-in-submit"
      >
        {t('venueFoodOwner.board.signIn')}
      </DuncitButton>
    </Stack>
  );
}
