import { useState } from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { Checkbox, FormControlLabel, FormHelperText, Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import type { useSignupPolicies } from '../policy-acceptance/useSignupPolicies';
import PolicySheet from './PolicySheet';

const HELPER_ID = 'consent-error';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  /** Admin's minimum joining age. */
  minAge: number;
  signup: ReturnType<typeof useSignupPolicies>;
}

/**
 * The one tick a new account needs — old enough, and every policy accepted —
 * with the policies themselves one tap away.
 */
export default function ConsentRow<T extends FieldValues>({ control, name, minAge, signup }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Stack spacing={0.5}>
      <Controller
        control={control}
        name={name}
        render={({ field, fieldState }) => (
          <Stack>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Checkbox
                    checked={Boolean(field.value)}
                    onChange={(event) => field.onChange(event.target.checked)}
                    onBlur={field.onBlur}
                    slotProps={{
                      input: {
                        ref: field.ref,
                        'aria-describedby': fieldState.error ? HELPER_ID : undefined,
                        'aria-invalid': fieldState.error ? true : undefined,
                        'data-testid': 'signup-consent',
                      } as object,
                    }}
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t('mweb.quickAuth.consentLabel', { vars: { years: minAge } })}
                  </Typography>
                }
              />
              <Link
                component="button"
                type="button"
                onClick={() => setOpen(true)}
                data-testid="signup-see-policies"
                variant="body2"
                sx={{ flexShrink: 0, minHeight: 32 }}
              >
                {t('mweb.quickAuth.seeAll')}
              </Link>
            </Stack>
            {fieldState.error && (
              <FormHelperText id={HELPER_ID} error role="alert">
                {fieldState.error.message}
              </FormHelperText>
            )}
          </Stack>
        )}
      />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('mweb.quickAuth.zeroTolerance')}
      </Typography>
      <PolicySheet
        open={open}
        onClose={() => setOpen(false)}
        policies={signup.policies}
        loading={signup.loading}
        failed={signup.failed}
      />
    </Stack>
  );
}
