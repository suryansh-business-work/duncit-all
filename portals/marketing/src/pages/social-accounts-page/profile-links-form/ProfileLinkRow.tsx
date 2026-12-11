import type { Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { BRAND_SOCIAL_ICONS, SectionCard } from '@duncit/ui';
import { brandSocialName, useTranslation } from '@duncit/app-settings';
import { BRAND_SOCIAL_LIMITS, type BrandSocialPlatform } from '@duncit/utils';
import { defaultTooltip, profileLinkSites, type ProfileLinksFormValues } from './profile-links.types';

interface Props {
  control: Control<ProfileLinksFormValues, unknown, ProfileLinksFormValues>;
  index: number;
  platform: BrandSocialPlatform;
  disabled: boolean;
}

/** One network: whether it shows, its link, and the words on hover — each saying what it does. */
export default function ProfileLinkRow({ control, index, platform, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const name = brandSocialName(t, platform);
  const Icon = BRAND_SOCIAL_ICONS[platform];
  return (
    <SectionCard title={name} icon={<Icon aria-hidden focusable="false" />}>
      <Grid container spacing={2} data-testid={`profile-link-${platform}`}>
        <Grid size={{ xs: 12 }}>
          <RhfSwitch
            control={control}
            name={`links.${index}.enabled`}
            label={t('marketing.profileLinks.show', { vars: { name } })}
            hint={t('marketing.profileLinks.showHint', { vars: { name } })}
            disabled={disabled}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 7 }}>
          <RhfTextField
            control={control}
            name={`links.${index}.url`}
            label={t('marketing.profileLinks.url', { vars: { name } })}
            hint={t('marketing.profileLinks.urlHint', { vars: { sites: profileLinkSites(platform) } })}
            type="url"
            disabled={disabled}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <RhfTextField
            control={control}
            name={`links.${index}.tooltip`}
            label={t('marketing.profileLinks.tooltip')}
            hint={t('marketing.profileLinks.tooltipHint', { vars: { max: BRAND_SOCIAL_LIMITS.tooltip, fallback: defaultTooltip(t, platform) } })}
            placeholder={defaultTooltip(t, platform)}
            disabled={disabled}
          />
        </Grid>
      </Grid>
    </SectionCard>
  );
}
