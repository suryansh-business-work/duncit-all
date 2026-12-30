import type { FieldDocs } from '../field-docs';

/** Marketing: actual Meta ads spend and the cost of recruiting for WhatsApp groups. */

export const META_ADS_DOCS: FieldDocs = {
  'QUERY:metaAdsStatus': {
    summary:
      'Marketing: whether Meta ads can be read, each ad account’s last read and why one failed, and which Facebook app entries hold an ad account ID and an ads token (never their values). Call it first. Settings are added in Marketing › Settings › Integrations › Facebook app; never ask for the token in chat.',
  },
  'QUERY:metaAdCampaignsTable': {
    summary:
      'Marketing: every Meta campaign over its whole life, Ads Manager ones included, one page at a time (query.page, query.page_size up to 100): actual spend by platform, budget, impressions, reach, clicks, link clicks, results and cost per result, from the last read (synced_at). Budget is what may be spent and spend is what was: never report one as the other. Link clicks are not group joins. Amounts are in currency, without tax.',
  },
  'QUERY:adAcquisitionReport': {
    summary:
      'Marketing: what recruiting for WhatsApp groups cost, by location, for campaigns about one topic: Instagram and other Meta spend, AiSensy WhatsApp spend and the total in rupees, with each campaign and tracking link behind it. A null amount means Meta has not been read (see meta_error): say it is unknown, never zero. group_joins is always null: do not present link clicks or delivered messages as joins. cost_is_estimate means AiSensy has not billed yet.',
    args: {
      keyword: { text: 'The topic to look for in campaign, ad, link and club names, such as a sport. Ask the user; do not guess.', minLength: 2, maxLength: 60 },
    },
  },
  'MUTATION:syncMetaAds': {
    summary:
      'Marketing: read the ad accounts’ campaign history from Meta now instead of waiting for the six-hourly read. Only Duncit’s copy changes: nothing on Meta is created, changed or started, and nothing is spent.',
  },
};
