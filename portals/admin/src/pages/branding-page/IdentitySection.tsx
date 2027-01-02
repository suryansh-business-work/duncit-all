import { Avatar, Box, Divider, Stack, TextField, Typography } from '@mui/material';
import MediaPickerField from '../../components/MediaPickerField';
import ColorField from '../../components/ColorField';
import type { BrandingFormState } from './queries';
import { primaryTokens } from './theme-tokens';
import { useTranslation } from '@duncit/shell';

interface Props {
  form: BrandingFormState;
  setForm: (next: BrandingFormState) => void;
}

export default function IdentitySection({ form, setForm }: Readonly<Props>) {
  const { t } = useTranslation();
  const update = <K extends keyof BrandingFormState>(k: K, v: BrandingFormState[K]) =>
    setForm({ ...form, [k]: v });
  // The brand primary is also the app's call-to-action colour: it writes the
  // primary steps of BOTH theme-token tables, where each mode can be fine-tuned.
  const updatePrimary = (color: string) => {
    const steps = primaryTokens(color);
    setForm({
      ...form,
      primary_color: color,
      theme_tokens_light: { ...form.theme_tokens_light, ...steps },
      theme_tokens_dark: { ...form.theme_tokens_dark, ...steps },
    });
  };

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{
        alignItems: "center"
      }}>
        <Avatar
          alt=""
          src={form.logo_url || undefined}
          variant="rounded"
          sx={{
            width: 96,
            height: 96,
            bgcolor: form.primary_color,
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          {form.app_name?.[0]?.toUpperCase() ?? 'D'}
        </Avatar>
        <Box>
          <Typography variant="subtitle2" sx={{
            color: "text.secondary"
          }}>
            Live preview
          </Typography>
          <Typography variant="h5" component="p">{form.app_name || 'App name'}</Typography>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            {form.support_email || 'support@example.com'}
          </Typography>
        </Box>
      </Stack>

      <Divider />

      <TextField
        label={t('admin.branding.appName')}
        helperText={t('admin.branding.appNameHint')}
        value={form.app_name}
        onChange={(e) => update('app_name', e.target.value)}
        fullWidth
        data-testid="branding-app-name"
      />
      <TextField
        label={t('admin.branding.tagline')}
        value={form.home_header_tagline}
        onChange={(e) => update('home_header_tagline', e.target.value)}
        fullWidth
        placeholder={t('admin.branding.taglinePlaceholder')}
        helperText={t('admin.branding.taglineHint')}
      />
      <MediaPickerField
        label={t('admin.branding.logoUrl')}
        value={form.logo_url}
        onChange={(url) => update('logo_url', url)}
        folder="/branding"
        helperText={t('admin.branding.logoHint')}
        showPreview={false}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} data-testid="branding-primary-color">
        <ColorField
          label={t('admin.branding.primaryColor')}
          value={form.primary_color}
          onChange={updatePrimary}
          helperText={t('admin.branding.primaryColorHint')}
        />
        <TextField
          label={t('admin.branding.supportEmail')}
          helperText={t('admin.branding.supportEmailHint')}
          value={form.support_email}
          onChange={(e) => update('support_email', e.target.value)}
          fullWidth
          type="email"
        />
      </Stack>
      <TextField
        label={t('admin.branding.supportPhone')}
        value={form.support_phone}
        onChange={(e) => update('support_phone', e.target.value)}
        fullWidth
        placeholder="+919999999999"
        helperText={t('admin.branding.supportPhoneHint')}
      />
    </Stack>
  );
}
