import { useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { BrandSocialLinks, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import ProfileLinkRow from './ProfileLinkRow';
import {
  profileLinksFormValues,
  profileLinksInput,
  profileLinksSchema,
  type ProfileLinksFormProps,
  type ProfileLinksFormValues,
} from './profile-links.types';

/** What visitors will see, from the form as it stands: hover an icon to read its hover text. */
function ProfileLinksPreview({ control }: Readonly<{ control: ReturnType<typeof useForm<ProfileLinksFormValues>>['control'] }>) {
  const { t } = useTranslation();
  const rows = useWatch({ control, name: 'links' });
  const shown = rows.filter((row) => row.enabled).map((row) => ({ platform: row.platform, url: row.url.trim(), tooltip: row.tooltip }));
  return (
    <SectionCard title={t('marketing.profileLinks.previewTitle')} subtitle={t('marketing.profileLinks.previewHint')}>
      <div data-testid="profile-links-preview">
        <BrandSocialLinks links={shown} testId="profile-links-preview-links" />
        {/* BrandSocialLinks draws nothing for a link it would refuse, so the empty note follows what it shows. */}
        {!shown.some((row) => row.url) && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="profile-links-preview-empty">
            {t('marketing.profileLinks.previewEmpty')}
          </Typography>
        )}
      </div>
    </SectionCard>
  );
}

/**
 * Marketing → Social → Profile Links: Duncit's own pages on each network. A
 * network that is switched on shows on the websites, the apps, the portals and
 * the onboarding pages. Read-only for anyone who may not change it.
 */
export default function ProfileLinksForm({ links, lastSaved, canEdit, onSubmit }: Readonly<ProfileLinksFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => profileLinksSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<ProfileLinksFormValues, unknown, ProfileLinksFormValues>({
    defaultValues: profileLinksFormValues(links),
    resolver: zodResolver(schema) as unknown as Resolver<ProfileLinksFormValues, unknown, ProfileLinksFormValues>,
    mode: 'onChange',
  });
  const disabled = !canEdit || formState.isSubmitting;
  const save = handleSubmit((values) => onSubmit(profileLinksInput(values)));
  const rows = profileLinksFormValues(links).links;

  return (
    <form noValidate onSubmit={save} data-testid="profile-links-form">
      <Stack spacing={2}>
        <Alert severity="info">{t('marketing.profileLinks.intro')}</Alert>
        {!canEdit && (
          <Alert severity="warning" data-testid="profile-links-read-only">
            {t('marketing.profileLinks.readOnly')}
          </Alert>
        )}
        <ProfileLinksPreview control={control} />
        {rows.map((row, index) => (
          <ProfileLinkRow key={row.platform} control={control} index={index} platform={row.platform} disabled={disabled} />
        ))}
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          {canEdit && (
            <DuncitButton
              type="submit"
              variant="contained"
              startIcon={<SaveIcon />}
              disabled={!formState.isDirty}
              loading={formState.isSubmitting}
              data-testid="profile-links-save"
            >
              {t('marketing.profileLinks.save')}
            </DuncitButton>
          )}
          {lastSaved && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="profile-links-last-saved">
              {t('marketing.profileLinks.lastSaved', { vars: { when: lastSaved } })}
            </Typography>
          )}
        </Stack>
      </Stack>
    </form>
  );
}
