import CampaignWizardPage from '../wizard/CampaignWizardPage';
import EmailCampaignForm, { blankEmailCampaign, copyOfEmailCampaign, fromEmailCampaign } from './email-campaign-form';
import { EMAIL_CAMPAIGN } from './queries';

/** The email wizard. */
export default function EmailWizardPage() {
  return (
    <CampaignWizardPage channel="EMAIL" query={EMAIL_CAMPAIGN} blank={blankEmailCampaign} from={fromEmailCampaign} copyOf={copyOfEmailCampaign} Form={EmailCampaignForm} />
  );
}
