export const categoryTypeDefs = /* GraphQL */ `
  enum CategoryLevel {
    SUPER
    CATEGORY
    SUB
  }

  enum CategoryMediaType {
    IMAGE
    VIDEO
  }

  type CategoryMedia {
    url: String!
    type: CategoryMediaType!
  }

  input CategoryMediaInput {
    url: String!
    type: CategoryMediaType
  }

  "Icon placement relative to the category label in the home vibe tabber."
  enum CategoryIconPosition {
    TOP
    BOTTOM
    LEFT
    RIGHT
  }

  "CATEGORY level only: per-surface icon placement + size for the vibe tabber."
  type CategoryIconLayout {
    position: CategoryIconPosition!
    width: Int!
    height: Int!
  }

  input CategoryIconLayoutInput {
    position: CategoryIconPosition
    width: Int
    height: Int
  }

  type Category {
    id: ID!
    name: String!
    slug: String!
    "The light-mode icon: an image URL, an emoji or an icon name."
    icon: String
    "The icon drawn in dark mode and on a selected (accent-filled) tile, the same kinds of value as icon; blank = use icon."
    icon_dark: String!
    "A one-colour line icon (white on transparent PNG) the apps tint to the colour theme; blank = use icon."
    line_icon_url: String! @deprecated(reason: "Use icon (light mode) and icon_dark (dark mode).")
    description: String
    media: [CategoryMedia!]!
    level: CategoryLevel!
    parent_id: ID
    is_active: Boolean!
    is_system: Boolean!
    "True when this category is on the branch of something the caller picked in the sign-up survey."
    matches_interests: Boolean!
    sort_order: Int!
    "SUB level only: may a host invite co-hosts to a pod in this sub-category?"
    allow_co_hosts: Boolean!
    "SUB level only: how many co-hosts one pod may carry (1-5)."
    max_co_hosts: Int!
    """
    SUB level only: the fewest people this activity needs to work. A host sizing
    a pod in this sub-category cannot go below it. 0 means no minimum is set.
    """
    min_pax: Int!
    "CATEGORY level only: icon layout for the mWeb vibe tabber."
    icon_layout_mweb: CategoryIconLayout
    "CATEGORY level only: icon layout for the native-app vibe tabber."
    icon_layout_native: CategoryIconLayout
    """
    Front face of the gift card sold under this category. Empty means no artwork
    was uploaded, and the clients render their generated gradient card instead.
    """
    gift_card_image_front: String!
    "Back face of the gift card sold under this category. Empty means no artwork."
    gift_card_image_back: String!
    created_at: String!
    updated_at: String!
  }

  input CategoryFilterInput {
    level: CategoryLevel
    parent_id: ID
    search: String
  }

  input CreateCategoryInput {
    name: String!
    level: CategoryLevel!
    parent_id: ID
    icon: String
    "The dark-mode icon, the same kinds of value as icon; blank = use icon."
    icon_dark: String
    "An https:// image URL, or blank. Deprecated: use icon and icon_dark."
    line_icon_url: String
    description: String
    media: [CategoryMediaInput!]
    sort_order: Int
    allow_co_hosts: Boolean
    max_co_hosts: Int
    min_pax: Int
    icon_layout_mweb: CategoryIconLayoutInput
    icon_layout_native: CategoryIconLayoutInput
    gift_card_image_front: String
    gift_card_image_back: String
  }

  input UpdateCategoryInput {
    name: String
    icon: String
    "The dark-mode icon, the same kinds of value as icon; blank = use icon."
    icon_dark: String
    "An https:// image URL, or blank. Deprecated: use icon and icon_dark."
    line_icon_url: String
    description: String
    media: [CategoryMediaInput!]
    sort_order: Int
    is_active: Boolean
    allow_co_hosts: Boolean
    max_co_hosts: Int
    min_pax: Int
    icon_layout_mweb: CategoryIconLayoutInput
    icon_layout_native: CategoryIconLayoutInput
    gift_card_image_front: String
    gift_card_image_back: String
  }

  extend type Query {
    categories(filter: CategoryFilterInput): [Category!]!
    category(category_id: ID!): Category
    categoryTree: [Category!]!
  }

  extend type Mutation {
    createCategory(input: CreateCategoryInput!): Category!
    updateCategory(category_id: ID!, input: UpdateCategoryInput!): Category!
    deleteCategory(category_id: ID!): Boolean!
  }
`;
