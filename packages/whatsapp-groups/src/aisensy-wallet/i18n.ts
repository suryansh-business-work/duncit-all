import { MARKETING_BUNDLE, MARKETING_CAMPAIGNS_BUNDLE, SHELL_BUNDLE, catalogueBranch, createBundleTranslation } from '@duncit/app-settings';

const campaigns = catalogueBranch(catalogueBranch(MARKETING_CAMPAIGNS_BUNDLE, 'marketing'), 'campaigns');

/**
 * The wallet speaks Marketing's words (`marketing.campaigns.whatsapp.*`), so a
 * stored translation applies on every console that shows it. Only the branches
 * it reads are layered under the console's own copy, for a console (such as
 * Communications) that does not ship Marketing's campaign bundle.
 */
export const useTranslation = createBundleTranslation({
  shell: { common: catalogueBranch(catalogueBranch(SHELL_BUNDLE, 'shell'), 'common') },
  marketing: {
    whatsappCampaigns: catalogueBranch(catalogueBranch(MARKETING_BUNDLE, 'marketing'), 'whatsappCampaigns'),
    campaigns: {
      check: catalogueBranch(campaigns, 'check'),
      whatsapp: catalogueBranch(campaigns, 'whatsapp'),
    },
  },
});

export type T = ReturnType<typeof useTranslation>['t'];
