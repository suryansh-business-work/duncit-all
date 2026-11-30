import { useState } from 'react';
import type { Control } from 'react-hook-form';
import { Alert, Stack } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { AisensySection, type AisensyCampaign, type AisensyTemplate } from '../communications';
import type { WhatsappEstimate } from '../queries';
import type { WhatsappCampaignValues } from '../whatsapp-campaign-form/whatsapp-campaign.types';
import AisensyForms, { type AisensyForm } from './AisensyForms';
import CampaignField from './CampaignField';
import SubmittedTemplates from './SubmittedTemplates';
import TemplateFacts from './TemplateFacts';
import type { Aisensy } from './useAisensy';

interface Props {
  control: Control<WhatsappCampaignValues>;
  aisensy: Aisensy;
  campaign: AisensyCampaign | null;
  template: AisensyTemplate | null;
  estimate: WhatsappEstimate | null;
  onPick: (campaignName: string) => void;
}

/** Which AiSensy campaign a message goes out on: one there is, or one made here. */
export default function CampaignCard({ control, aisensy, campaign, template, estimate, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const [form, setForm] = useState<AisensyForm | null>(null);
  const [submitted, setSubmitted] = useState<readonly string[]>([]);
  const { configured, campaigns, loading, error, refetch } = aisensy;

  return (
    <SectionCard
      title={t('marketing.campaigns.whatsapp.campaignTitle')}
      subtitle={t('marketing.campaigns.whatsapp.campaignText')}
      action={
        <DuncitButton size="small" startIcon={<RefreshIcon />} loading={loading} onClick={() => refetch().then(() => undefined, () => undefined)} sx={{ flexShrink: 0 }}>
          {t('marketing.campaigns.whatsapp.reread')}
        </DuncitButton>
      }
    >
      <Stack spacing={2} sx={{ pt: 1 }}>
        {!aisensy.hasKey && <Alert severity="warning">{t('marketing.campaigns.whatsapp.noKey')}</Alert>}
        {/* Says why there is nothing to pick from; what a saved message has is still shown under it. */}
        <AisensySection configured={configured} loading={loading} error={error} count={campaigns.length} emptyText={t('marketing.whatsappCampaigns.aisensyReturnedNoCampaignsForThis')}>
          {null}
        </AisensySection>
        <CampaignField control={control} aisensy={aisensy} />
        {campaign && <TemplateFacts campaign={campaign} template={template} estimate={estimate} />}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setForm('campaign')}>
            {t('marketing.campaigns.whatsapp.createCampaign')}
          </DuncitButton>
          <DuncitButton size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setForm('template')}>
            {t('marketing.campaigns.whatsapp.createTemplate')}
          </DuncitButton>
        </Stack>
        <SubmittedTemplates names={submitted} templates={aisensy.templates} onCreateCampaign={() => setForm('campaign')} />
      </Stack>
      <AisensyForms
        aisensy={aisensy}
        open={form}
        onClose={() => setForm(null)}
        onCampaign={onPick}
        onTemplate={(name) => setSubmitted((names) => [...names, name])}
      />
    </SectionCard>
  );
}
