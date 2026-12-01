import { campaignAboutFacts } from '@duncit/utils';
import { StateChip } from '../parts/chips';
import { FactGrid } from '../parts/FactGrid';
import type { CampaignFields } from '../types';
import { useCampaignWords } from '../words';

/** The campaign itself: where it is, who it was for, when it ran and who made it. */
export function CampaignAbout({ campaign }: Readonly<{ campaign: CampaignFields }>) {
  const words = useCampaignWords();
  return (
    <FactGrid
      facts={campaignAboutFacts(campaign)}
      words={words}
      first={{ id: 'state', label: words.t('campaignHistory.about.state'), value: <StateChip state={campaign.state} /> }}
      testId="campaign-about"
      factTestId="campaign-about"
    />
  );
}
