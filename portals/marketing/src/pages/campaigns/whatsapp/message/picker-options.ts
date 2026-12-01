import { campaignFor, templateFor, type AisensyCampaign, type AisensyTemplate } from '../communications';
import { isLive } from './useAisensy';

/** One line of the AiSensy campaign picker. */
export interface CampaignOption {
  name: string;
  /** What AiSensy says of it; empty for one it does not have. */
  status: string;
  template: string;
  category: string;
  live: boolean;
}

interface Catalogue {
  campaigns: readonly AisensyCampaign[];
  templates: readonly AisensyTemplate[];
}

const byName = (a: CampaignOption, b: CampaignOption): number => a.name.localeCompare(b.name);

/** The campaigns that can be sent, then the ones that cannot. The one a saved message has is always among them, even when AiSensy does not know it. */
export function campaignOptions({ campaigns, templates }: Catalogue, picked: string): CampaignOption[] {
  const all = [...campaigns];
  const options = all.map((campaign): CampaignOption => {
    const template = templateFor(campaign.name, all, [...templates]);
    return { name: campaign.name, status: campaign.status, template: campaign.template_name, category: template?.category ?? '', live: isLive(campaign) };
  });
  if (picked && !campaignFor(picked, all)) options.push({ name: picked, status: '', template: '', category: '', live: false });
  return [...options.filter((option) => option.live).sort(byName), ...options.filter((option) => !option.live).sort(byName)];
}
