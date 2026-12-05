import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, FormControlLabel, FormLabel, InputAdornment, Radio, MenuItem, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { ACCESS_COPY } from '../../labels';
import { LIVE_LINK_ACCESS, LIVE_LINK_EXPIRY_DAYS, liveLinkDefaults, makeLiveLinkSchema, type LiveLinkValues } from './live-link.types';

interface Props {
  busy: boolean;
  /** Why the last try failed, kept above the fields. */
  apiError?: string | null;
  /** Only a Super Admin may make a link anyone can open; the server refuses it for everyone else too. */
  canMakePublic: boolean;
  onSubmit: (values: LiveLinkValues) => void;
  onCancel: () => void;
}

/** Name, who can open the link (and its password), and how long it lasts. */
export default function LiveLinkForm({ busy, apiError = null, canMakePublic, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const schema = useMemo(() => makeLiveLinkSchema(t), [t]);
  const { control, handleSubmit, setValue } = useForm<LiveLinkValues>({ resolver: zodResolver(schema), defaultValues: liveLinkDefaults, mode: 'onTouched' });
  const access = useWatch({ control, name: 'access' });
  const expiryOptions = LIVE_LINK_EXPIRY_DAYS.map((days) => ({
    value: String(days),
    label: days === 1 ? t('admin.liveUsers.share.oneDay') : t('admin.liveUsers.share.days', { vars: { count: days } }),
  }));
  const reveal = (
    <InputAdornment position="end">
      <DuncitIconButton
        onClick={() => setShow((value) => !value)}
        aria-label={t(show ? 'admin.liveUsers.share.hidePassword' : 'admin.liveUsers.share.showPassword')}
        aria-pressed={show}
        size="small"
        data-testid="live-link-toggle-password"
      >
        {show ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
      </DuncitIconButton>
    </InputAdornment>
  );

  return (
    <Stack spacing={2.5} component="form" onSubmit={handleSubmit(onSubmit)} noValidate data-testid="live-link-form">
      {apiError && (
        <Alert severity="error" data-testid="live-link-error">
          {apiError}
        </Alert>
      )}
      <RhfTextField
        control={control}
        name="label"
        label={t('admin.liveUsers.share.label')}
        hint={t('admin.liveUsers.share.labelHint')}
        required
        fullWidth
        slotProps={{ htmlInput: { 'data-testid': 'live-link-label' } }}
      />
      <Stack spacing={1} component="fieldset" sx={{ border: 0, p: 0, m: 0 }}>
        <FormLabel component="legend">{t('admin.liveUsers.share.access')}</FormLabel>
        <RadioGroup
          value={access}
          onChange={(event) => {
            const picked = LIVE_LINK_ACCESS.find((option) => option === event.target.value);
            if (picked) setValue('access', picked, { shouldValidate: true });
          }}
        >
          {LIVE_LINK_ACCESS.filter((option) => option !== 'PUBLIC' || canMakePublic).map((option) => (
            <FormControlLabel
              key={option}
              value={option}
              control={<Radio slotProps={{ input: { 'aria-describedby': `live-link-access-${option}-hint` } }} />}
              data-testid={`live-link-access-${option}`}
              label={
                <Stack sx={{ py: 0.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {t(ACCESS_COPY[option].label)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }} id={`live-link-access-${option}-hint`}>
                    {t(ACCESS_COPY[option].hint)}
                  </Typography>
                </Stack>
              }
            />
          ))}
        </RadioGroup>
      </Stack>
      {access === 'PASSWORD' && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <RhfTextField
            control={control}
            name="password"
            type={show ? 'text' : 'password'}
            label={t('admin.liveUsers.share.password')}
            autoComplete="new-password"
            required
            fullWidth
            slotProps={{ input: { endAdornment: reveal }, htmlInput: { 'data-testid': 'live-link-password' } }}
          />
          <RhfTextField
            control={control}
            name="confirm_password"
            type={show ? 'text' : 'password'}
            label={t('admin.liveUsers.share.confirmPassword')}
            autoComplete="new-password"
            required
            fullWidth
            slotProps={{ htmlInput: { 'data-testid': 'live-link-confirm' } }}
          />
        </Stack>
      )}
      <Controller
        control={control}
        name="expires_in_days"
        render={({ field }) => (
          <TextField
            select
            fullWidth
            label={t('admin.liveUsers.share.expiry')}
            value={String(field.value)}
            onChange={(event) => field.onChange(Number(event.target.value))}
            onBlur={field.onBlur}
            slotProps={{ htmlInput: { 'data-testid': 'live-link-expiry' } }}
          >
            {expiryOptions.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        )}
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={busy} data-testid="live-link-cancel">
          {t('admin.liveUsers.share.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" loading={busy} data-testid="live-link-submit">
          {t('admin.liveUsers.share.create')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
