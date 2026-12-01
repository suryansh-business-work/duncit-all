import CampaignWizardPage from '../wizard/CampaignWizardPage';
import { WHATSAPP_CAMPAIGN } from './queries';
import WhatsappCampaignForm, { blankWhatsappCampaign, copyOfWhatsappCampaign, fromWhatsappCampaign } from './whatsapp-campaign-form';

/** The WhatsApp wizard. */
export default function WhatsappWizardPage() {
  return (
    <CampaignWizardPage
      channel="WHATSAPP"
      query={WHATSAPP_CAMPAIGN}
      blank={blankWhatsappCampaign}
      from={fromWhatsappCampaign}
      copyOf={copyOfWhatsappCampaign}
      Form={WhatsappCampaignForm}
    />
  );
}
