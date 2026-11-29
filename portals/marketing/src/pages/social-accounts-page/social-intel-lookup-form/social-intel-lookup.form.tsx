import { useMemo } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormControlLabel, Stack, Switch, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { lookupDefaults, lookupSchema, type SocialIntelLookupFormProps, type SocialIntelLookupValues } from './social-intel-lookup.types';

/**
 * Social Intelligence › Look up a profile: an Instagram username or profile
 * link, optionally the city and locality to match its captions against, and
 * whether to ask Meta again instead of a recent read (that spends a request).
 */
export default function SocialIntelLookupForm({ busy, onSubmit }: Readonly<SocialIntelLookupFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => lookupSchema(t), [t]);
  const { control, handleSubmit } = useForm<SocialIntelLookupValues, unknown, SocialIntelLookupValues>({
    defaultValues: lookupDefaults,
    resolver: zodResolver(schema) as unknown as Resolver<SocialIntelLookupValues, unknown, SocialIntelLookupValues>,
  });
  const submit = handleSubmit((values) => onSubmit(values));
  const text = (name: 'username' | 'city' | 'area', label: string, helper?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          {...field}
          label={label}
          size="small"
          required={name === 'username'}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message ?? helper}
          disabled={busy}
          slotProps={{ htmlInput: { 'data-testid': `social-intel-${name}` } }}
          sx={{ flex: name === 'username' ? 2 : 1, minWidth: 0 }}
        />
      )}
    />
  );

  return (
    <form noValidate onSubmit={submit} data-testid="social-intel-lookup-form">
      <Stack spacing={1.5}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          {text('username', t('marketing.socialIntel.username'), t('marketing.socialIntel.usernameHint'))}
          {text('city', t('marketing.socialIntel.city'))}
          {text('area', t('marketing.socialIntel.area'))}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
          <Controller
            control={control}
            name="refresh"
            render={({ field }) => (
              <FormControlLabel
                control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} disabled={busy} />}
                label={t('marketing.socialIntel.refresh')}
              />
            )}
          />
          <DuncitButton type="submit" variant="contained" startIcon={<SearchIcon />} loading={busy} data-testid="social-intel-lookup">
            {t('marketing.socialIntel.lookUp')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
