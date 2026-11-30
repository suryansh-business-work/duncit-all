import { POPUP_CAMPAIGN } from '../queries';
import AppWizardPage from '../wizard/AppWizardPage';
import PopupCampaignForm, { blankPopupCampaign, copyOfPopupCampaign, fromPopupCampaign } from './popup-campaign-form';

/** The popup wizard. */
export default function PopupWizardPage() {
  return <AppWizardPage channel="POPUP" query={POPUP_CAMPAIGN} blank={blankPopupCampaign} from={fromPopupCampaign} copyOf={copyOfPopupCampaign} Form={PopupCampaignForm} />;
}
