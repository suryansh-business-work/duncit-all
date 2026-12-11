import gql from 'graphql-tag';

export const socialProfileLinksTypeDefs = gql`
  "A network Duncit keeps its own profile on, in the order every surface shows them."
  enum BrandSocialPlatform {
    FACEBOOK
    INSTAGRAM
    YOUTUBE
    THREADS
    X
    SNAPCHAT
    LINKEDIN
    WHATSAPP
    TELEGRAM
    PINTEREST
  }

  "One of Duncit's own profiles that is switched on: what the websites, apps and portals show."
  type BrandSocialLink {
    platform: BrandSocialPlatform!
    url: String!
    "The words shown on hover. Empty: the surface shows its own 'Follow Duncit on …'."
    tooltip: String!
  }

  "One network's row in Marketing › Social Accounts › Profile Links, switched on or off."
  type BrandSocialLinkSetting {
    platform: BrandSocialPlatform!
    "Shown everywhere while true. Only a row with a link can be on."
    enabled: Boolean!
    "The full https:// link to Duncit's profile on this network. May be blank while switched off."
    url: String!
    tooltip: String!
  }

  "Every network's row, in display order."
  type BrandSocialLinkSettings {
    links: [BrandSocialLinkSetting!]!
    "When the rows were last saved; null when nobody has saved them yet."
    updated_at: String
    "Whether the person asking may change the rows (Super Admin and Marketing Manager)."
    can_edit: Boolean!
  }

  input BrandSocialLinkInput {
    platform: BrandSocialPlatform!
    enabled: Boolean!
    "A full https:// link on the network's own site; required while enabled, at most 300 characters."
    url: String!
    "At most 80 characters. Leave it empty for 'Follow Duncit on …'."
    tooltip: String
  }

  extend type Query {
    "Duncit's own social profiles that are switched on, in display order. Public: every website, app and portal draws them."
    brandSocialLinks: [BrandSocialLink!]!
    "Every network's row, on or off: Marketing › Social Accounts › Profile Links."
    brandSocialLinkSettings: BrandSocialLinkSettings!
  }

  extend type Mutation {
    "Save the rows given; a network left out keeps what it had. Read brandSocialLinkSettings first."
    saveBrandSocialLinks(links: [BrandSocialLinkInput!]!): BrandSocialLinkSettings!
  }
`;
