import gql from 'graphql-tag';

export const onboardingIntroTypeDefs = gql`
  """
  Duncit's social links, shown with their icons on the onboarding survey pages — a blank link is hidden.
  X, Instagram, YouTube and Facebook come from Marketing › Social Accounts › Profile Links (blank when
  switched off there); newer clients read brandSocialLinks, which also has Threads, Snapchat and the rest.
  """
  type OnboardingSocialHandles {
    x_url: String!
    instagram_url: String!
    youtube_url: String!
    facebook_url: String!
    website_url: String!
  }

  "The featured image on each Earn with Duncit card, keyed by the card's icon key — Duncit's default when none is set."
  type EarnCardImages {
    host: String!
    venue: String!
    ecomm: String!
    club: String!
    freelancer: String!
  }

  "The rich-text intro shown first on each onboarding flow — blank fields skip straight to the category picker."
  type OnboardingIntro {
    host_intro_html: String!
    venue_intro_html: String!
    ecomm_intro_html: String!
    club_admin_intro_html: String!
    social_handles: OnboardingSocialHandles!
    earn_card_images: EarnCardImages!
  }

  "Each link must be a full https:// address, or empty to hide it."
  input OnboardingSocialHandlesInput {
    x_url: String @deprecated(reason: "Set in Marketing › Social Accounts › Profile Links (saveBrandSocialLinks); a value sent here is kept but no longer shown.")
    instagram_url: String @deprecated(reason: "Set in Marketing › Social Accounts › Profile Links (saveBrandSocialLinks); a value sent here is kept but no longer shown.")
    youtube_url: String @deprecated(reason: "Set in Marketing › Social Accounts › Profile Links (saveBrandSocialLinks); a value sent here is kept but no longer shown.")
    facebook_url: String @deprecated(reason: "Set in Marketing › Social Accounts › Profile Links (saveBrandSocialLinks); a value sent here is kept but no longer shown.")
    website_url: String
  }

  "Each image must be a full https:// address, or empty to fall back to Duncit's default."
  input EarnCardImagesInput {
    host: String
    venue: String
    ecomm: String
    club: String
    freelancer: String
  }

  input UpdateOnboardingIntroInput {
    host_intro_html: String
    venue_intro_html: String
    ecomm_intro_html: String
    club_admin_intro_html: String
    social_handles: OnboardingSocialHandlesInput
    earn_card_images: EarnCardImagesInput
  }

  extend type Query {
    "Onboarding-intro copy for the four onboarding flows, read before the category picker."
    onboardingIntro: OnboardingIntro!
  }

  extend type Mutation {
    updateOnboardingIntro(input: UpdateOnboardingIntroInput!): OnboardingIntro!
  }
`;
