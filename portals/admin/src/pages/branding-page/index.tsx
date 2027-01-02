import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Divider, Snackbar, Stack, Typography } from '@mui/material';
import BrandingWatermarkIcon from '@mui/icons-material/BrandingWatermark';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard } from '@duncit/ui';
import BrandingAccordion from './BrandingAccordion';
import IdentitySection from './IdentitySection';
import { ThemeTokensSection, toThemeTokensInput } from './theme-tokens';
import { ColorThemesSection, HostCardSection } from './color-themes';
import LegalLinksSection from './LegalLinksSection';
import PlatformAssetsSection from './PlatformAssetsSection';
import WebsiteAssetsSection from './WebsiteAssetsSection';
import FontsSection from './FontsSection';
import StudioSplashSection from './studio-splash';
import { PLATFORM_SECTIONS } from './sizeGuides';
import {
  BRANDING,
  UPDATE_BRANDING,
  emptyBrandingForm,
  toIconLayoutInput,
  type BrandingFormState,
} from './queries';
import { useTranslation } from '@duncit/shell';

export default function BrandingPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<any>(BRANDING, { fetchPolicy: 'cache-and-network' });
  const [updateMut] = useMutation<any>(UPDATE_BRANDING, { refetchQueries: ['Branding'] });

  const [form, setForm] = useState<BrandingFormState>(emptyBrandingForm);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [opError, setOpError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.branding) {
      const b = data.branding;
      const next = { ...emptyBrandingForm };
      (Object.keys(next) as (keyof BrandingFormState)[]).forEach((key) => {
        // `next[key]` narrows to the INTERSECTION of every field's type once the
        // form holds more than one — with booleans alongside the strings that is
        // `never`, and no value is assignable to it. The write is safe (same key
        // on both sides); the cast is what says so per assignment rather than
        // widening the form's own types.
        (next as Record<string, unknown>)[key] = b[key] ?? emptyBrandingForm[key];
      });
      // Every other field is a scalar; the layout is an object, so it arrives
      // carrying Apollo's __typename and would be posted straight back into
      // CategoryIconLayoutInput, which rejects it.
      next.home_all_vibe_icon_layout = toIconLayoutInput(b.home_all_vibe_icon_layout);
      // Same for the two token objects.
      next.theme_tokens_light = toThemeTokensInput(b.theme_tokens_light);
      next.theme_tokens_dark = toThemeTokensInput(b.theme_tokens_dark);
      setForm(next);
    }
  }, [data]);

  const submit = async () => {
    setBusy(true);
    setOpError(null);
    try {
      await updateMut({ variables: { input: form } });
      setToast(t('admin.branding.saved'));
    } catch (e: any) {
      setOpError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return <QueryGuard loading spinnerSx={{ p: 6 }} />;
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={1} sx={{
        alignItems: "center"
      }}>
        <BrandingWatermarkIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1">{t('admin.branding.title')}</Typography>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            Identity, per-platform assets (favicon · logo · splash) — every app reads these live,
            nothing is hard-coded.
          </Typography>
        </Box>
      </Stack>

      {error && <Alert severity="error">{error.message}</Alert>}

      <Stack>
        <BrandingAccordion
          title={t('admin.branding.identity')}
          subtitle={t('admin.branding.identityHint')}
          defaultExpanded
        >
          <IdentitySection form={form} setForm={setForm} />
        </BrandingAccordion>

        <BrandingAccordion title={t('admin.branding.colorThemes')} subtitle={t('admin.branding.colorThemesHint')}>
          <ColorThemesSection form={form} setForm={setForm} />
        </BrandingAccordion>

        <BrandingAccordion title={t('admin.branding.hostCard')} subtitle={t('admin.branding.hostCardHint')}>
          <HostCardSection form={form} setForm={setForm} />
        </BrandingAccordion>

        <BrandingAccordion title={t('admin.branding.discoverCard')} subtitle={t('admin.branding.discoverCardHint')}>
          <HostCardSection form={form} setForm={setForm} card="discover" />
        </BrandingAccordion>

        <BrandingAccordion
          title={t('admin.branding.themeTokens')}
          subtitle={t('admin.branding.themeTokensHint')}
        >
          <ThemeTokensSection form={form} setForm={setForm} />
        </BrandingAccordion>

        {PLATFORM_SECTIONS.map((section) => (
          <BrandingAccordion
            key={section.prefix}
            title={section.title}
            subtitle={section.subtitle}
          >
            <PlatformAssetsSection
              prefix={section.prefix}
              sizes={section.sizes}
              form={form}
              setForm={setForm}
            />
          </BrandingAccordion>
        ))}

        {/* Saved on its own, per app: not part of the Save Branding button below. */}
        <BrandingAccordion title={t('admin.branding.studioSplash')} subtitle={t('admin.branding.studioSplashHint')}>
          <StudioSplashSection />
        </BrandingAccordion>

        <BrandingAccordion
          title={t('admin.branding.legalLinks')}
          subtitle={t('admin.branding.legalLinksHint')}
        >
          <LegalLinksSection form={form} setForm={setForm} />
        </BrandingAccordion>

        <BrandingAccordion
          title={t('admin.branding.websiteLogos')}
          subtitle={t('admin.branding.websiteHint')}
        >
          <WebsiteAssetsSection form={form} setForm={setForm} />
        </BrandingAccordion>


        <BrandingAccordion
          title={t('admin.branding.fonts')}
          subtitle={t('admin.branding.fontsHint')}
        >
          <FontsSection form={form} setForm={setForm} />
        </BrandingAccordion>
      </Stack>

      {opError && <Alert severity="error" data-testid="branding-error">{opError}</Alert>}

      <Divider />
      <Stack direction="row" sx={{
        justifyContent: "flex-end"
      }}>
        <DuncitButton variant="contained" size="large" onClick={submit} disabled={busy} data-testid="branding-save">
          {busy ? 'Saving…' : 'Save Branding'}
        </DuncitButton>
      </Stack>

      <Snackbar
        open={!!toast}
        autoHideDuration={2500}
        onClose={() => setToast(null)}
        message={toast ?? ''}
      />
    </Stack>
  );
}
