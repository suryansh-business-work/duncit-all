import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, InputAdornment, Stack } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { kitchenLoginDefaults, makeKitchenLoginSchema, type KitchenLoginValues } from './kitchen-login.types';

interface Props {
  /** The role's e-mail when it already has a login; the password is never shown back, so it is typed again. */
  email?: string;
  busy: boolean;
  /** The server's refusal, kept above the fields so nothing typed is lost. */
  apiError?: string | null;
  onSubmit: (values: KitchenLoginValues) => void;
  onCancel: () => void;
}

/** Set or change one staff screen's e-mail and password. */
export default function KitchenLoginForm({ email = '', busy, apiError = null, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const schema = useMemo(() => makeKitchenLoginSchema(t), [t]);
  const { control, handleSubmit } = useForm<KitchenLoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...kitchenLoginDefaults, email },
    mode: 'onBlur',
  });
  const type = show ? 'text' : 'password';
  const toggle = (
    <InputAdornment position="end">
      <DuncitIconButton
        onClick={() => setShow((value) => !value)}
        aria-label={show ? t('venueFoodOwner.board.hidePassword') : t('venueFoodOwner.board.showPassword')}
        aria-pressed={show}
        edge="end"
        data-testid="kitchen-login-toggle-password"
      >
        {show ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
      </DuncitIconButton>
    </InputAdornment>
  );

  return (
    <Stack spacing={2} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="kitchen-login-form">
      {apiError && <Alert severity="error">{apiError}</Alert>}
      <RhfTextField
        control={control}
        name="email"
        type="email"
        label={t('venueFoodOwner.kitchen.email')}
        hint={t('venueFoodOwner.kitchen.emailHint')}
        autoComplete="off"
        required
        data-testid="kitchen-login-email"
      />
      <RhfTextField
        control={control}
        name="new_password"
        type={type}
        label={t('venueFoodOwner.kitchen.password')}
        hint={t('venueFoodOwner.kitchen.passwordHint')}
        autoComplete="new-password"
        required
        slotProps={{ input: { endAdornment: toggle } }}
        data-testid="kitchen-login-password"
      />
      <RhfTextField
        control={control}
        name="confirm_password"
        type={type}
        label={t('venueFoodOwner.kitchen.confirmPassword')}
        autoComplete="new-password"
        required
        data-testid="kitchen-login-confirm"
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={busy}>
          {t('venueFoodOwner.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="kitchen-login-save">
          {t('venueFoodOwner.kitchen.save')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
