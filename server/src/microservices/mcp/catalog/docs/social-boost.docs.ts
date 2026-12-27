import { BOOST_LIMITS } from '@modules/crm/marketing/social/boost/boost.input';
import type { FieldDocs } from '../field-docs';

/** Marketing › Social › Boosted Posts: an Instagram post run as a Meta ad. */

const ID = 'The boost’s id, from marketing_social_boosts_table or marketing_create_social_boost.';
const AGE = { text: 'Age of the people shown the ad.', minimum: BOOST_LIMITS.minAge, maximum: BOOST_LIMITS.maxAge };

export const SOCIAL_BOOST_DOCS: FieldDocs = {
  'QUERY:socialBoostSetup': {
    summary:
      'Marketing: whether posts can be boosted, the ad account’s currency, the daily limit for all running boosts and how much of it is taken. Call it first. When configured is false, the ad account ID and token are added in Marketing › Settings › Integrations › Facebook app; never ask for the token in chat.',
  },
  'QUERY:socialBoostablePosts': {
    summary: 'Marketing: the published Instagram posts that can be boosted, newest first, with the account_id and media_id a boost needs.',
  },
  'QUERY:socialBoostCities': {
    summary: 'Marketing: the cities Meta can target that match a name. A boost takes the key from here.',
    args: { q: 'At least two letters of the city’s name.' },
  },
  'QUERY:socialBoostsTable': {
    summary: 'Marketing: every boost with its status, budget, figures and verdict as last read. For one boost’s newest figures call marketing_social_boost.',
  },
  'QUERY:socialBoost': {
    summary:
      'Marketing: how one boost is doing: spend, people reached, link clicks, which age group and placement answered, a verdict and what to do next (reasons and suggestions are codes with a value). With read_error the figures are older ones, from read_at: say so.',
    args: { id: ID, refresh: 'Ask Meta now, at most once a minute. Left out, Meta is asked when the figures are over 15 minutes old.' },
  },
  'MUTATION:createSocialBoost': {
    summary:
      'Marketing: make the ad for one Instagram post on Meta, PAUSED. It spends nothing. Ask the user for the city, daily budget and days; do not guess them. Then show the total and, only after they say yes, call marketing_start_social_boost.',
    args: {
      'input.request_id': { text: 'A fresh random key for this boost. Sending it again returns the same boost.', minLength: 8, maxLength: 64 },
      'input.account_id': 'From marketing_social_boostable_posts.',
      'input.media_id': 'From marketing_social_boostable_posts.',
      'input.goal': 'REACH shows it to as many people as the budget buys; TRAFFIC brings visits to link_url.',
      'input.link_url': 'An https link. Needed for TRAFFIC.',
      'input.daily_budget': { text: 'Whole units of the ad account’s currency a day, no more than the daily limit.', minimum: 1 },
      'input.total_budget': { text: 'What all its days may spend together, no more than daily_budget x days. Left out, it is daily_budget x days.', minimum: 1 },
      'input.budget_key': { text: 'A name for a budget several boosts share. Give budget_limit with it.', maxLength: 100 },
      'input.budget_limit': { text: 'The most every boost with this budget_key may spend together. A boost that would pass it is refused.', minimum: 1 },
      'input.days': { text: 'How many days it runs after it is started.', minimum: 1, maximum: BOOST_LIMITS.maxDays },
      'input.cities': 'The cities to show it in.',
      'input.cities[].key': 'From marketing_social_boost_cities.',
      'input.cities[].name': 'The city’s name, from the same place.',
      'input.cities[].region': 'The city’s state, from the same place.',
      'input.age_min': AGE,
      'input.age_max': AGE,
    },
  },
  'MUTATION:startSocialBoost': {
    summary:
      'Marketing: switch a paused boost on. THIS SPENDS REAL MONEY from the ad account: daily_budget each day for its days, plus taxes. Tell the user that total and get their yes first.',
    args: { id: ID },
  },
  'MUTATION:pauseSocialBoost': {
    summary: 'Marketing: stop a boost from spending. It can be started again while its days are not over.',
    args: { id: ID },
  },
};
