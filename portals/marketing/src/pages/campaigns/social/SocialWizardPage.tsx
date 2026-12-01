import type { ComponentType } from 'react';
import type { SocialChannel } from '../channels';
import CampaignWizardPage, { type CampaignFormProps } from '../wizard/CampaignWizardPage';
import { SOCIAL_CAMPAIGN } from './queries';
import SocialCampaignForm, { blankSocialCampaign, copyOfSocialCampaign, fromSocialCampaign, type SocialCampaignValues } from './social-campaign-form';

/** The wizard of one network. All six are the same one, held to the rules of the network it is for. */
export function socialWizard(channel: SocialChannel): ComponentType {
  const variables = { channel };
  const from = fromSocialCampaign(channel);
  const copyOf = copyOfSocialCampaign(channel);
  // Made once, so that the form is not a new one every time the page is drawn.
  const Form = (props: Readonly<CampaignFormProps<SocialCampaignValues>>) => <SocialCampaignForm {...props} channel={channel} />;

  return function SocialWizardPage() {
    return <CampaignWizardPage channel={channel} query={SOCIAL_CAMPAIGN} variables={variables} blank={blankSocialCampaign} from={from} copyOf={copyOf} Form={Form} />;
  };
}
