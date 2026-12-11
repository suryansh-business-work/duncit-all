import type { ReactElement } from 'react';
import { Card, Stack, Tooltip, Typography } from '@mui/material';
import LanguageIcon from '@mui/icons-material/Language';
import { DuncitButton } from '@duncit/buttons';
import { brandSocialLinkLabel, brandSocialName, brandSocialTooltip } from '@duncit/i18n';
import { socialHandleLinks, type SocialHandles } from '@duncit/onboarding';
import { BRAND_SOCIAL_ICONS } from '@duncit/ui';
import { visibleBrandSocialLinks, type BrandSocialLink } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** `onboardingIntro.social_handles` — null until the intro query answers. Only its website is drawn. */
  handles?: Partial<SocialHandles> | null;
  /** `brandSocialLinks`, read with the intro. */
  brandLinks?: readonly Partial<BrandSocialLink>[] | null;
}

interface Chip {
  key: string;
  url: string;
  name: string;
  label: string;
  hint: string;
  icon: ReactElement;
}

/**
 * "Social Media Handles" on the survey pages behind each "Tell me more":
 * Duncit's profiles switched on in Marketing › Social Accounts › Profile Links,
 * in display order, then the website set in Onboarding > Onboarding Intro.
 * Renders nothing when there is no link. Native twin:
 * components/survey-onboarding/SocialHandlesSection.
 */
export default function SocialHandlesSection({ handles, brandLinks }: Readonly<Props>) {
  const { t } = useTranslation();
  const chips: Chip[] = visibleBrandSocialLinks(brandLinks ?? []).map((link) => {
    const Icon = BRAND_SOCIAL_ICONS[link.platform];
    return {
      key: link.platform.toLowerCase(),
      url: link.url,
      name: brandSocialName(t, link.platform),
      label: brandSocialLinkLabel(t, link.platform),
      hint: brandSocialTooltip(t, link.platform, link.tooltip),
      icon: <Icon />,
    };
  });
  const website = socialHandleLinks(handles).find((link) => link.key === 'website_url');
  if (website) {
    const name = t('mweb.socialHandles.website');
    chips.push({ key: website.key, url: website.url, name, label: t('mweb.socialHandles.opensInNewTab', { vars: { name } }), hint: '', icon: <LanguageIcon /> });
  }
  if (chips.length === 0) return null;

  return (
    <Card
      component="section"
      data-testid="survey-gate-social-handles"
      aria-labelledby="survey-gate-social-handles-title"
      sx={{ p: 2, mt: 3 }}
    >
      <Typography id="survey-gate-social-handles-title" component="h2" sx={{ fontSize: 16, fontWeight: 600, mb: 1.5 }}>
        {t('mweb.socialHandles.title')}
      </Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
        {chips.map((chip) => (
          <Tooltip key={chip.key} title={chip.hint} describeChild>
            <DuncitButton
              data-testid={`survey-gate-social-${chip.key}`}
              href={chip.url}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
              startIcon={chip.icon}
              aria-label={chip.label}
            >
              {chip.name}
            </DuncitButton>
          </Tooltip>
        ))}
      </Stack>
    </Card>
  );
}
