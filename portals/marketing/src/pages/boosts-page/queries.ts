import { gql } from '@apollo/client';

const BOOST_FIELDS = gql`
  fragment SocialBoostFields on SocialBoost {
    id
    account_name
    permalink
    caption
    goal
    daily_budget
    days
    total_budget
    currency
    city_names
    age_min
    age_max
    status
    error
    created_at
    end_at
    spend
    reach
    link_clicks
    verdict
  }
`;

export const SOCIAL_BOOSTS_TABLE = gql`
  query SocialBoostsTable($query: TableQueryInput) {
    socialBoostsTable(query: $query) {
      total
      rows {
        ...SocialBoostFields
      }
    }
  }
  ${BOOST_FIELDS}
`;

export const SOCIAL_BOOST = gql`
  query SocialBoost($id: ID!, $refresh: Boolean) {
    socialBoost(id: $id, refresh: $refresh) {
      ...SocialBoostFields
      read_at
      read_error
      impressions
      frequency
      reasons {
        code
        value
      }
      suggestions {
        code
        value
      }
      segments {
        kind
        label
        spend
        reach
        link_clicks
      }
    }
  }
  ${BOOST_FIELDS}
`;

export const SOCIAL_BOOST_SETUP = gql`
  query SocialBoostSetup {
    socialBoostSetup {
      configured
      has_account
      currency
      daily_cap
      committed
      error
    }
  }
`;

export const SOCIAL_BOOSTABLE_POSTS = gql`
  query SocialBoostablePosts {
    socialBoostablePosts {
      account_id
      account_name
      media_id
      caption
      permalink
    }
  }
`;

export const SOCIAL_BOOST_CITIES = gql`
  query SocialBoostCities($q: String!) {
    socialBoostCities(q: $q) {
      key
      name
      region
    }
  }
`;

export const CREATE_SOCIAL_BOOST = gql`
  mutation CreateSocialBoost($input: SocialBoostInput!) {
    createSocialBoost(input: $input) {
      id
      status
    }
  }
`;

export const START_SOCIAL_BOOST = gql`
  mutation StartSocialBoost($id: ID!) {
    startSocialBoost(id: $id) {
      id
      status
    }
  }
`;

export const PAUSE_SOCIAL_BOOST = gql`
  mutation PauseSocialBoost($id: ID!) {
    pauseSocialBoost(id: $id) {
      id
      status
    }
  }
`;
