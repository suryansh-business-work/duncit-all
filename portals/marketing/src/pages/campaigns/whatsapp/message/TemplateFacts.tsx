import { Box, Stack } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { InfoRow, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { AISENSY_CAMPAIGN_STATUS_COLORS, AISENSY_TEMPLATE_STATUS_COLORS, statusKey, type AisensyCampaign, type AisensyTemplate } from '../communications';
import type { WhatsappEstimate } from '../queries';
import { categoryLabel, pricePerMessage } from '../whatsapp-copy';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } } as const;

interface Props {
  campaign: AisensyCampaign;
  template: AisensyTemplate | null;
  estimate: WhatsappEstimate | null;
}

/** The template behind the picked campaign: what it is, whether it may be sent, and what one message on it costs. */
export default function TemplateFacts({ campaign, template, estimate }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const price = estimate?.category ? pricePerMessage(estimate.rate, estimate.currency, locale) : EM_DASH;
  return (
    <Box sx={FACTS} data-testid="template-facts">
      <InfoRow label={t('marketing.whatsappCampaigns.template')} value={campaign.template_name || EM_DASH} />
      <InfoRow
        label={t('shell.common.status')}
        value={
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <StatusChip
              status={statusKey(campaign.status)}
              label={t('marketing.campaigns.whatsapp.campaignIs', { vars: { status: campaign.status } })}
              colorMap={AISENSY_CAMPAIGN_STATUS_COLORS}
            />
            {template && (
              <StatusChip
                status={statusKey(template.status)}
                label={t('marketing.campaigns.whatsapp.templateIs', { vars: { status: template.status } })}
                colorMap={AISENSY_TEMPLATE_STATUS_COLORS}
              />
            )}
          </Stack>
        }
      />
      <InfoRow label={t('marketing.whatsappCampaigns.category')} value={categoryLabel(t, template?.category ?? '')} />
      <InfoRow label={t('marketing.campaigns.whatsapp.cost.perMessage')} value={price} />
      <InfoRow label={t('marketing.common.language')} value={template?.language || EM_DASH} />
      <InfoRow label={t('marketing.whatsappCampaigns.parameters')} value={template ? template.param_count : EM_DASH} />
    </Box>
  );
}
