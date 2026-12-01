import { useState } from 'react';
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { TemplateSample, type AisensyTemplate } from '../communications';
import { takesPage, type WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import { asSent, linksIn } from './links';
import type { Aisensy } from './useAisensy';
import { asFallback, hasFallback } from './variables';

interface Props {
  values: Pick<WhatsappCampaignValues, 'wa_campaign_name' | 'template_params' | 'media_url' | 'media_filename' | 'buttons'>;
  template: AisensyTemplate | null;
  aisensy: Pick<Aisensy, 'base' | 'rules'>;
}

/** The message as it arrives, with each person's own links where the links are. */
export default function MessagePreview({ values, template, aisensy: { base, rules } }: Readonly<Props>) {
  const { t } = useTranslation();
  const [withFallbacks, setWithFallbacks] = useState(false);
  const code = t('marketing.campaigns.whatsapp.ownCode');
  const texts = values.template_params.map(({ value }) => (withFallbacks ? asFallback(value) : value));
  const params = texts.map((value) => (base ? asSent(value, `${base}${code}`) : value));
  const buttons = values.buttons.map(({ index, value, url }) => ({ index, value: takesPage(rules.isOurs(values.wa_campaign_name, index), url) ? code : value }));
  const shortened = base !== '' && texts.some((value) => linksIn(value).length > 0);
  const fallbacks = values.template_params.some(({ value }) => hasFallback(value));

  return (
    <SectionCard title={t('marketing.campaigns.whatsapp.previewTitle')}>
      {template ? (
        <Stack spacing={1} data-testid="message-preview">
          {fallbacks && (
            <FormControlLabel
              control={<Switch size="small" checked={withFallbacks} onChange={(event) => setWithFallbacks(event.target.checked)} />}
              label={t('marketing.campaigns.whatsapp.previewFallbacks')}
            />
          )}
          <TemplateSample template={template} params={params} media={{ url: values.media_url, filename: values.media_filename }} buttons={buttons} />
          {shortened && (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('marketing.campaigns.whatsapp.shortened')}
            </Typography>
          )}
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.campaigns.whatsapp.previewNone')}
        </Typography>
      )}
    </SectionCard>
  );
}
