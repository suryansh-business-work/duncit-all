import { mountPortal } from '@duncit/shell';
import { createSessionUserLoader } from '@duncit/user-context';
import {
  AI_BUNDLE,
  ANALYTICS_BUNDLE,
  CAMPAIGN_HISTORY_BUNDLE,
  flattenCatalogue,
  MARKETING_AUDIENCE_BUNDLE,
  MARKETING_BUNDLE,
  MARKETING_CAMPAIGNS_APP_BUNDLE,
  MARKETING_CAMPAIGNS_BUNDLE,
  MARKETING_CAMPAIGNS_SOCIAL_BUNDLE,
  MARKETING_CHATS_BUNDLE,
  MARKETING_FOLLOWERS_BUNDLE,
  MARKETING_COMPETITORS_BUNDLE,
  MARKETING_PLANNER_BUNDLE,
  MARKETING_POST_INSIGHTS_BUNDLE,
  MARKETING_REPLY_OPTIONS_BUNDLE,
  MARKETING_ALERTS_BUNDLE,
  MARKETING_COMMENTS_BUNDLE,
  MARKETING_WEBSITE_BUNDLE,
  MARKETING_SOCIAL_GUIDE_BUNDLE,
  MARKETING_VIDEO_GENERATION_BUNDLE,
  TECH_BUNDLE,
  WHATSAPP_BUNDLE,
} from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { urlConfigs } from './config/url-configs';
import { apolloClient } from './apollo';
import { appConfig } from './config/app-config';
import App from './App';

mountPortal({
  config: appConfig,
  apolloClient,
  graphqlUrl: urlConfigs.graphqlUrl,
  logsPortal: logs.portal.marketing,
  // This portal's OWN namespaces, layered over the shell's.
  i18nFallback: {
    // This portal's OWN namespace, layered over the shell chrome's.
    ...flattenCatalogue(MARKETING_BUNDLE),
    ...flattenCatalogue(MARKETING_AUDIENCE_BUNDLE),
    ...flattenCatalogue(MARKETING_CAMPAIGNS_BUNDLE),
    ...flattenCatalogue(MARKETING_CAMPAIGNS_APP_BUNDLE),
    ...flattenCatalogue(MARKETING_CAMPAIGNS_SOCIAL_BUNDLE),
    // What a campaign's channels, states and reasons are called, shared with a person's campaign history.
    ...flattenCatalogue(CAMPAIGN_HISTORY_BUNDLE),
    // A WhatsApp campaign is written on the Communications console's own AiSensy parts, which read `marketingWhatsapp.*`.
    ...flattenCatalogue(WHATSAPP_BUNDLE),
    ...flattenCatalogue(MARKETING_SOCIAL_GUIDE_BUNDLE),
    ...flattenCatalogue(MARKETING_CHATS_BUNDLE),
    ...flattenCatalogue(MARKETING_FOLLOWERS_BUNDLE),
    ...flattenCatalogue(MARKETING_COMPETITORS_BUNDLE),
    ...flattenCatalogue(MARKETING_PLANNER_BUNDLE),
    ...flattenCatalogue(MARKETING_VIDEO_GENERATION_BUNDLE),
    ...flattenCatalogue(MARKETING_POST_INSIGHTS_BUNDLE),
    ...flattenCatalogue(MARKETING_REPLY_OPTIONS_BUNDLE),
    ...flattenCatalogue(MARKETING_ALERTS_BUNDLE),
    ...flattenCatalogue(MARKETING_COMMENTS_BUNDLE),
    // Website Campaigns and Website Occasions.
    ...flattenCatalogue(MARKETING_WEBSITE_BUNDLE),
    // Contacts is the Analytics console's Contacts page.
    ...flattenCatalogue(ANALYTICS_BUNDLE),
    // Settings › Integrations edits this console's keys with the Tech console's
    // own Environment Variables editor, which reads `tech.*`.
    ...flattenCatalogue(TECH_BUNDLE),
    // Reel Studio moved here from the AI console and kept its `ai.reels.*`
    // keys, so the copy every deployment already translated still resolves.
    ...flattenCatalogue(AI_BUNDLE),
  },
  loadUser: createSessionUserLoader(apolloClient),
  children: <App />,
});
