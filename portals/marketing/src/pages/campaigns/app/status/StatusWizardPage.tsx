import { STATUS_CAMPAIGN } from '../queries';
import AppWizardPage from '../wizard/AppWizardPage';
import StatusCampaignForm, { blankStatusCampaign, copyOfStatusCampaign, fromStatusCampaign } from './status-campaign-form';

/** The status wizard. */
export default function StatusWizardPage() {
  return <AppWizardPage channel="STATUS" query={STATUS_CAMPAIGN} blank={blankStatusCampaign} from={fromStatusCampaign} copyOf={copyOfStatusCampaign} Form={StatusCampaignForm} />;
}
