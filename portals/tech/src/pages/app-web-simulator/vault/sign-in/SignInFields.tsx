import { useMemo, useState } from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { Alert, InputAdornment } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { Cell } from '../../settings/forms/FormGrid';
import { hasSignInDetails } from '../labels';
import type { SignInMessages } from './sign-in.types';

export function useSignInMessages(): SignInMessages {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      email: t('simulatorAdmin.vault.emailInvalid'),
      phone: t('simulatorAdmin.vault.phoneInvalid'),
      password: t('simulatorAdmin.vault.passwordRequired'),
      tooLong: t('simulatorAdmin.vault.detailsTooLong'),
    }),
    [t],
  );
}

interface Props<T extends FieldValues> {
  control: Control<T, unknown, T>;
  authType: string;
  identifier: Path<T>;
  password: Path<T>;
}

/** The email or phone number, and the password. Nothing to type for an account a person signs in. */
export default function SignInFields<T extends FieldValues>({ control, authType, identifier, password }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  if (!hasSignInDetails(authType)) {
    return (
      <Cell wide>
        <Alert severity="info">{t('simulatorAdmin.vault.noDetails')}</Alert>
      </Cell>
    );
  }
  const phone = authType === 'PHONE_PASSWORD';
  return (
    <>
      <Cell wide>
        <Alert severity="warning">{t('simulatorAdmin.vault.neverShown')}</Alert>
      </Cell>
      <Cell>
        <RhfTextField
          control={control}
          name={identifier}
          label={phone ? t('simulatorAdmin.vault.phone') : t('simulatorAdmin.vault.email')}
          hint={phone ? t('simulatorAdmin.vault.phoneHint') : t('simulatorAdmin.vault.emailHint')}
          required
          autoComplete="off"
          slotProps={{ htmlInput: { inputMode: phone ? 'numeric' : 'email' } }}
        />
      </Cell>
      <Cell>
        <RhfTextField
          control={control}
          name={password}
          type={shown ? 'text' : 'password'}
          label={t('simulatorAdmin.vault.password')}
          required
          autoComplete="new-password"
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <DuncitIconButton
                    size="small"
                    aria-label={shown ? t('simulatorAdmin.vault.hidePassword') : t('simulatorAdmin.vault.showPassword')}
                    onClick={() => setShown((before) => !before)}
                  >
                    {shown ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                  </DuncitIconButton>
                </InputAdornment>
              ),
            },
          }}
        />
      </Cell>
    </>
  );
}
