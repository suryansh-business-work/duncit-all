import { campaignRecipientFacts, type CampaignChannel, type CampaignRecipientLike } from '@duncit/utils';
import { FactGrid } from '../parts/FactGrid';
import { useCampaignWords } from '../words';

interface Props {
  recipient: CampaignRecipientLike;
  channel: CampaignChannel;
  /** The symbol revenue and cost are in; the default one when not given. */
  currency?: string;
}

/** Everything known about one person's part in a campaign: how they were reached, when, and what came of it. */
export function CampaignRecipientFacts({ recipient, channel, currency }: Readonly<Props>) {
  const words = useCampaignWords(currency);
  return <FactGrid facts={campaignRecipientFacts(recipient, channel)} words={words} testId="campaign-facts" factTestId="campaign-fact" />;
}
