import { getUrlConfigs } from '@config/url-configs';
import { joinUrl } from '@utils/url';
import type { ComponentInput } from '../shared/wx.component';
import type { WxGoal, WxObjective, WxSite } from '../shared/wx.types';

/**
 * Starting points for the campaigns the marketing team runs. They are drafts to
 * edit: nothing limits a campaign to what is listed here, and a template never
 * names a price, a date or a number of its own. Its links are written with the
 * names below, and become this environment's own addresses when it is used.
 */

const APP = '{app}';
const PARTNERS = '{partners}';
const ADS = '{ads}';
const MAIN = '{main}';

export interface CampaignTemplate {
  key: string;
  name: string;
  description: string;
  objective: WxObjective;
  goal: WxGoal;
  sites: readonly WxSite[];
  components: ComponentInput[];
}

type Values = ComponentInput['values'];

const bar = (heading: string, cta_label: string, cta_url: string): ComponentInput => ({ type: 'ANNOUNCEMENT_BAR', values: { heading, cta_label, cta_url } });
const inline = (values: Values): ComponentInput => ({ type: 'INLINE_BANNER', placement: 'INLINE_PRIMARY', values });
const hero = (values: Values): ComponentInput => ({ type: 'HERO_BANNER', values });
const sticky = (heading: string, cta_label: string, cta_url: string): ComponentInput => ({ type: 'STICKY_BOTTOM_BAR', values: { heading, cta_label, cta_url } });

const form = (lead_type: string, form_fields: string[], values: Values): ComponentInput => ({
  type: 'LEAD_FORM',
  placement: 'INLINE_SECONDARY',
  suppress_after_conversion: true,
  values: { lead_type, form_fields, ...values },
});

const HOST_FIELDS = ['EMAIL', 'PHONE', 'CITY', 'INSTAGRAM'];
const VENUE_FIELDS = ['EMAIL', 'PHONE', 'CITY', 'ADDRESS', 'ORGANISATION'];

const TEMPLATES: readonly CampaignTemplate[] = [
  {
    key: 'app_download',
    name: 'App download',
    description: 'A bar and a bottom bar that send visitors to the app.',
    objective: 'APP_DOWNLOADS',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [bar('Plans with real people are better in the app.', 'Get the app', '/'), sticky('Duncit is on your phone too.', 'Get the app', '/')],
  },
  {
    key: 'pod_booking',
    name: 'Pod booking',
    description: 'Takes visitors from the home page to the pods that are coming up.',
    objective: 'POD_BOOKINGS',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [hero({ eyebrow: 'This week', heading: 'Find a pod near you', body: 'Small groups, real places and people who want to meet.', cta_label: 'See pods', cta_url: APP })],
  },
  {
    key: 'referral',
    name: 'Referral promotion',
    description: 'Asks visitors to bring a friend.',
    objective: 'REFERRALS',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [inline({ heading: 'Bring a friend along', body: 'Share your invite and do your next pod together.', cta_label: 'Invite a friend', cta_url: APP })],
  },
  {
    key: 'user_acquisition',
    name: 'New members',
    description: 'A dialog for people who are new here, after they have read a little.',
    objective: 'USER_ACQUISITION',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [
      {
        type: 'PROMO_POPUP',
        trigger: 'SCROLL',
        scroll_percent: 50,
        frequency: 'ONCE_PER_PERIOD',
        frequency_hours: 168,
        values: { heading: 'New here?', body: 'Join a pod this week and meet people who like what you like.', cta_label: 'Join Duncit', cta_url: APP },
      },
    ],
  },
  {
    key: 'city_launch',
    name: 'City launch',
    description: 'A campaign page with a form for a city Duncit is opening in.',
    objective: 'CITY_LAUNCH',
    goal: 'LEAD',
    sites: ['MAIN'],
    components: [
      bar('Duncit is coming to your city.', 'Tell me when', '/campaign/city-launch'),
      {
        type: 'LANDING_PAGE',
        values: {
          page_slug: 'city-launch',
          page_seo_title: 'Duncit is coming to your city',
          page_seo_description: 'Leave your details and hear from us when the first pods open in your city.',
          heading: 'Duncit is coming to your city',
          body: 'Leave your details and we will write to you when the first pods open.',
          show_form: true,
          lead_type: 'GENERAL',
          form_fields: ['EMAIL', 'CITY'],
        },
      },
    ],
  },
  {
    key: 'promotional_offer',
    name: 'Promotional offer',
    description: 'A countdown bar and a banner for an offer that ends.',
    objective: 'OFFER',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [
      { type: 'COUNTDOWN_BANNER', placement: 'TOP_BAR', values: { heading: 'The offer ends soon', cta_label: 'See the offer', cta_url: APP } },
      inline({ heading: 'An offer for this week', body: 'Say what it is and who it is for.', cta_label: 'See the offer', cta_url: APP }),
    ],
  },
  {
    key: 'feature_announcement',
    name: 'Feature announcement',
    description: 'A card in the corner for something new.',
    objective: 'FEATURE_ANNOUNCEMENT',
    goal: 'CTA_CLICK',
    sites: ['MAIN'],
    components: [{ type: 'SLIDE_IN_CARD', trigger: 'DELAY', delay_seconds: 8, values: { eyebrow: 'New', heading: 'Say what is new', body: 'One sentence about what it does.', cta_label: 'Show me', cta_url: '/' } }],
  },
  {
    key: 'host_onboarding',
    name: 'Host onboarding',
    description: 'A bar and a form for people who want to host.',
    objective: 'HOST_ONBOARDING',
    goal: 'LEAD',
    sites: ['EARNWITH'],
    components: [bar('Host what you love and earn from it.', 'Become a host', '#'), form('HOST_LEAD', HOST_FIELDS, { heading: 'Host with Duncit', body: 'Tell us what you would like to host. We will call you.', form_submit_label: 'Talk to me' })],
  },
  {
    key: 'creator_acquisition',
    name: 'Creator acquisition',
    description: 'A form for creators.',
    objective: 'CREATOR_ACQUISITION',
    goal: 'LEAD',
    sites: ['EARNWITH'],
    components: [form('CREATOR_LEAD', ['EMAIL', 'PHONE', 'CITY', 'INSTAGRAM'], { heading: 'Create with Duncit', body: 'Bring your audience to real places and earn from it.', form_submit_label: 'Work with us' })],
  },
  {
    key: 'community_onboarding',
    name: 'Community onboarding',
    description: 'A form for people who run a community.',
    objective: 'COMMUNITY_ONBOARDING',
    goal: 'LEAD',
    sites: ['EARNWITH'],
    components: [form('COMMUNITY_LEAD', ['EMAIL', 'PHONE', 'CITY', 'ORGANISATION'], { heading: 'Bring your community', body: 'Run your meetups on Duncit, with tickets, venues and attendance taken care of.', form_submit_label: 'Bring my community' })],
  },
  {
    key: 'earning_opportunities',
    name: 'Earning opportunities',
    description: 'An opening banner about ways to earn.',
    objective: 'HOST_ONBOARDING',
    goal: 'CTA_CLICK',
    sites: ['EARNWITH'],
    components: [hero({ heading: 'Earn from what you already do', body: 'Host, create or run a community. Pick what suits you.', cta_label: 'See how', cta_url: '#' })],
  },
  {
    key: 'workshop_hosts',
    name: 'Workshop hosts',
    description: 'A form for people who teach.',
    objective: 'HOST_ONBOARDING',
    goal: 'LEAD',
    sites: ['EARNWITH'],
    components: [form('HOST_LEAD', HOST_FIELDS, { eyebrow: 'Workshops', heading: 'Teach a workshop', body: 'Pottery, cooking, photography: if you can teach it, people will come.', form_submit_label: 'I want to teach' })],
  },
  {
    key: 'advertiser_acquisition',
    name: 'Advertiser acquisition',
    description: 'A bar and an enquiry form for advertisers.',
    objective: 'ADVERTISER_ACQUISITION',
    goal: 'LEAD',
    sites: ['ADS'],
    components: [
      bar('Reach people on their way out of the house.', 'Advertise', ADS),
      form('GENERAL', ['EMAIL', 'PHONE', 'ORGANISATION', 'MESSAGE'], { heading: 'Talk to the ads team', body: 'Tell us what you sell and whom you want to reach.', form_submit_label: 'Send' }),
    ],
  },
  {
    key: 'advertising_credits',
    name: 'Advertising credits',
    description: 'A banner for advertising credit.',
    objective: 'OFFER',
    goal: 'CTA_CLICK',
    sites: ['ADS'],
    components: [inline({ heading: 'Advertising credit', body: 'Say how much, for whom and until when.', cta_label: 'Start a campaign', cta_url: ADS })],
  },
  {
    key: 'advertising_offer',
    name: 'Advertising offer',
    description: 'A countdown to the end of an advertising offer.',
    objective: 'OFFER',
    goal: 'CTA_CLICK',
    sites: ['ADS'],
    components: [{ type: 'COUNTDOWN_BANNER', placement: 'INLINE_PRIMARY', values: { heading: 'The offer ends soon', body: 'Say what the offer is.', cta_label: 'Book a placement', cta_url: ADS } }],
  },
  {
    key: 'brand_partnership',
    name: 'Brand partnership',
    description: 'A dialog for brands that are about to leave.',
    objective: 'BRAND_PARTNERSHIP',
    goal: 'CTA_CLICK',
    sites: ['ADS'],
    components: [{ type: 'EXIT_INTENT_POPUP', values: { heading: 'Before you go', body: 'Brands also run pods with us. Ask how.', cta_label: 'Contact us', cta_url: `${MAIN}/contact` } }],
  },
  {
    key: 'ads_leads',
    name: 'Lead generation for ads',
    description: 'A campaign page with a form.',
    objective: 'LEAD_GENERATION',
    goal: 'LEAD',
    sites: ['ADS'],
    components: [
      {
        type: 'LANDING_PAGE',
        values: {
          page_slug: 'advertise',
          page_seo_title: 'Advertise with Duncit',
          page_seo_description: 'Tell us what you sell and whom you want to reach.',
          heading: 'Advertise with Duncit',
          body: 'Tell us what you sell and whom you want to reach. We will suggest a plan.',
          show_form: true,
          lead_type: 'GENERAL',
          form_fields: ['EMAIL', 'PHONE', 'ORGANISATION', 'MESSAGE'],
        },
      },
    ],
  },
  {
    key: 'venue_onboarding',
    name: 'Venue onboarding',
    description: 'A bar and a form for venues.',
    objective: 'VENUE_ONBOARDING',
    goal: 'LEAD',
    sites: ['PARTNERS'],
    components: [bar('Fill your quiet hours with pods.', 'List your venue', PARTNERS), form('VENUE_LEAD', VENUE_FIELDS, { heading: 'List your venue', body: 'Tell us about your place. We will call you.', form_submit_label: 'List my venue' })],
  },
  {
    key: 'venue_kit',
    name: 'Venue Kit',
    description: 'Takes venues to the Venue Kit page.',
    objective: 'VENUE_ONBOARDING',
    goal: 'CTA_CLICK',
    sites: ['PARTNERS', 'MAIN'],
    components: [inline({ eyebrow: 'Venue Kit', heading: 'Everything a venue needs, in one kit', body: 'Table labels, ordering and more for your place.', cta_label: 'See the Venue Kit', cta_url: `${MAIN}/venue-kit` })],
  },
  {
    key: 'subscription_offer',
    name: 'Subscription offer',
    description: 'A bottom bar for a subscription offer.',
    objective: 'SUBSCRIPTION_OFFER',
    goal: 'CTA_CLICK',
    sites: ['PARTNERS'],
    components: [sticky('Say what the offer is.', 'See the plan', `${MAIN}/venue-kit`)],
  },
  {
    key: 'business_automation',
    name: 'Business automation',
    description: 'An opening banner about running a venue with less work.',
    objective: 'VENUE_ONBOARDING',
    goal: 'CTA_CLICK',
    sites: ['PARTNERS'],
    components: [hero({ heading: 'Less paperwork, more guests', body: 'Bookings, orders and payouts in one place.', cta_label: 'Open the partner app', cta_url: PARTNERS })],
  },
  {
    key: 'demo_booking',
    name: 'Free demo',
    description: 'A floating button and a form to book a demo.',
    objective: 'DEMO_BOOKING',
    goal: 'LEAD',
    sites: ['PARTNERS'],
    components: [
      { type: 'FLOATING_CTA', trigger: 'DELAY', delay_seconds: 6, values: { cta_label: 'Book a free demo', cta_url: '#' } },
      form('VENUE_LEAD', VENUE_FIELDS, { heading: 'Book a free demo', body: 'Pick a time with our team and see it work for your venue.', form_submit_label: 'Book a demo' }),
    ],
  },
  {
    key: 'partner_acquisition',
    name: 'Partner acquisition',
    description: 'A bar on the Partner and Earn With websites.',
    objective: 'VENUE_ONBOARDING',
    goal: 'CTA_CLICK',
    sites: ['PARTNERS', 'EARNWITH'],
    components: [bar('Grow with Duncit as a partner.', 'Become a partner', PARTNERS)],
  },
];

async function addresses(): Promise<readonly (readonly [string, string])[]> {
  const urls = await getUrlConfigs();
  return [
    [APP, urls.mwebUrl],
    [PARTNERS, urls.partnersUrl],
    [ADS, urls.adsUrl],
    [MAIN, urls.websiteUrl],
  ];
}

/** Every template, its links on this environment. */
export async function campaignTemplates(): Promise<CampaignTemplate[]> {
  const known = await addresses();
  const linked = (link: unknown): unknown => {
    const found = known.find(([name]) => typeof link === 'string' && link.startsWith(name));
    const address = found ? joinUrl(found[1], String(link).slice(found[0].length)) : link;
    // A development address is plain http, which no button may lead to.
    return String(address).startsWith('http:') ? '/' : address;
  };
  return TEMPLATES.map((template) => ({
    ...template,
    components: template.components.map((component) => ({ ...component, values: { ...component.values, ...('cta_url' in component.values ? { cta_url: linked(component.values.cta_url) } : {}) } })),
  }));
}

export async function campaignTemplate(key: string): Promise<CampaignTemplate | null> {
  const all = await campaignTemplates();
  return all.find((template) => template.key === key) ?? null;
}

export async function templatesFor(site?: WxSite | null): Promise<CampaignTemplate[]> {
  const all = await campaignTemplates();
  return all.filter((template) => !site || template.sites.includes(site));
}
