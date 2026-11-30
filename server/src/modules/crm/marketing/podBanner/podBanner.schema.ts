import gql from 'graphql-tag';

export const podBannerTypeDefs = gql`
  """
  The size of a banner. PORTRAIT 1080x1350 (Instagram feed), SQUARE 1080x1080
  (Instagram, Facebook), STORY 1080x1920 (Instagram and WhatsApp stories),
  LANDSCAPE 1200x628 (WhatsApp, websites, Facebook link posts).
  """
  enum PodBannerSize {
    PORTRAIT
    SQUARE
    STORY
    LANDSCAPE
  }

  """
  How a banner was designed. TEMPLATE: a Duncit banner style filled with the
  pod's details and the chosen Media Library images. CUSTOM: a layout written
  by a person or an AI chat (design_json) and drawn by the server.
  """
  enum PodBannerEngine {
    TEMPLATE
    CUSTOM
  }

  "What a template banner was made from."
  type PodBannerTemplate {
    "The look; null when it is picked from the pod's category."
    style: PodBannerStyle
    "A BACKGROUND image laid under the whole banner."
    background_asset_id: ID
    "A PHOTO used where the style puts the pod's photo."
    photo_asset_id: ID
    "LOGO images shown in a row at the top, at most 3."
    logo_asset_ids: [ID!]!
    "A STICKER laid on top, near the button."
    sticker_asset_id: ID
    "The title on the banner; empty uses the pod's own title."
    headline: String!
    "The words on the button; empty uses the default."
    cta_text: String!
  }

  "One banner made for a pod, kept in Marketing > Banners."
  type PodBanner {
    id: ID!
    name: String!
    pod_id: ID!
    pod_title: String!
    "When the pod starts, ISO 8601."
    pod_start: String!
    club_name: String!
    city_name: String!
    "The pod page."
    pod_url: String!
    engine: PodBannerEngine!
    size: PodBannerSize!
    width: Int!
    height: Int!
    "The rendered JPEG on the Duncit CDN."
    image_url: String!
    "The template choices; null for a CUSTOM banner."
    template: PodBannerTemplate
    "The layout as JSON; empty for a TEMPLATE banner."
    design_json: String!
    "Every Media Library image the banner uses."
    asset_ids: [ID!]!
    "The pod's tracking short link (the same one its promotions use), for the caption."
    tracking_url: String!
    created_by_name: String!
    updated_by_name: String!
    created_at: String
    updated_at: String
  }

  type PodBannerTablePage {
    rows: [PodBanner!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  """
  A pod found from a link, with every word a banner may use about it. The
  text is already formatted in the admin time zone and in rupees; a banner
  must not state any other pod detail.
  """
  type PodBannerTarget {
    pod_id: ID!
    title: String!
    "When it starts, ISO 8601."
    starts_at: String!
    club_name: String!
    city_name: String!
    category_names: [String!]!
    pod_url: String!
    "A short line above the title: the category or the city."
    kicker: String!
    weekday: String!
    date: String!
    time: String!
    place: String!
    "The fee, or Free."
    price: String!
    about: String!
    includes: [String!]!
    "The pod's own photos on the Duncit CDN; pod_photo index 0 is the first."
    photo_urls: [String!]!
    venue_name: String!
    host_name: String!
    "True when the venue gave a logo (image source venue_logo)."
    has_venue_logo: Boolean!
    "True when the host gave a logo (image source host_logo)."
    has_host_logo: Boolean!
  }

  "One typeface a banner layout can use, by its role."
  type PodBannerFont {
    "display, serif, sans or sans_bold."
    role: String!
    name: String!
    note: String!
  }

  "The colours of one Duncit banner style, for layouts that should look like the brand."
  type PodBannerPalette {
    style: PodBannerStyle!
    bg: String!
    surface: String!
    ink: String!
    muted: String!
    accent: String!
    accent_ink: String!
  }

  "The canvas a banner of one size is drawn on."
  type PodBannerCanvas {
    size: PodBannerSize!
    width: Int!
    height: Int!
    "Keep text and logos at least this many px inside every edge."
    safe_margin: Int!
    fonts: [PodBannerFont!]!
    palettes: [PodBannerPalette!]!
  }

  input PodBannerTemplateInput {
    "The pod: a link to its page, its short link, or its id."
    pod: String!
    size: PodBannerSize!
    "Up to 80 characters; empty names it after the pod and the size."
    name: String
    "Empty picks the look from the pod's category."
    style: PodBannerStyle
    "A BACKGROUND image from the Media Library."
    background_asset_id: ID
    "A PHOTO from the Media Library; without one the pod's own photo is used."
    photo_asset_id: ID
    "Up to 3 LOGO images from the Media Library."
    logo_asset_ids: [ID!]
    "A STICKER image from the Media Library."
    sticker_asset_id: ID
    "Up to 60 characters; empty uses the pod's title."
    headline: String
    "Up to 18 characters; empty uses the default."
    cta_text: String
  }

  input PodBannerTemplateUpdate {
    size: PodBannerSize!
    "Up to 80 characters; empty names it after the pod and the size."
    name: String
    style: PodBannerStyle
    background_asset_id: ID
    photo_asset_id: ID
    logo_asset_ids: [ID!]
    sticker_asset_id: ID
    headline: String
    cta_text: String
  }

  input PodBannerDesignInput {
    "The pod: a link to its page, its short link, or its id."
    pod: String!
    size: PodBannerSize!
    "Up to 80 characters; empty names it after the pod and the size."
    name: String
    "The layout as a JSON object; the format is described on designPodBanner."
    design_json: String!
  }

  extend type Query {
    """
    Every saved banner, newest first. Filters: engine, size, pod_id,
    created_at; search matches the banner name, the pod title and the club.
    """
    podBannersTable(query: TableQueryInput): PodBannerTablePage!
    "One saved banner."
    podBanner(id: ID!): PodBanner!
    """
    Find the pod a banner is for from a link to its page, its short link or
    its id, with the words a banner may use. Only a published, public pod can
    have a banner.
    """
    podBannerTarget(link: String!): PodBannerTarget!
    "The width, height, safe margin, typefaces and brand colours of a banner size."
    podBannerCanvas(size: PodBannerSize!): PodBannerCanvas!
  }

  extend type Mutation {
    """
    Make a banner for a pod from a Duncit banner style, the pod's details and
    the chosen Media Library images, and save it in Banners.
    """
    createPodBanner(input: PodBannerTemplateInput!): PodBanner!
    """
    Draw a banner from a layout you write and save it in Banners. Read the pod
    with podBannerTarget and the canvas with podBannerCanvas first. design_json
    is an object with background and layers. background: color (#RRGGBB),
    optionally asset_id (a BACKGROUND or PHOTO image) or pod_photo (an index
    into photo_urls), and optionally scrim (color and opacity 0 to 1) laid over
    the picture. layers: drawn in order, at most 60, each one of these types.
    text: text, x, y, width, font (display, serif, sans or sans_bold), size 12
    to 300, optional min_size (shrinks to fit), max_lines 1 to 12, color,
    align (left or center), upper (capitals), leading 0.8 to 2.5. image:
    source (asset, pod_photo, brand_logo, venue_logo, host_logo or qr),
    asset_id for asset, index for pod_photo, x, y, w, h, fit (cover or
    contain), shape (rect, round or circle), radius. rect: x, y, w, h, color,
    opacity, radius. pill: text, x, y, font, size, color, ink (the text
    colour), radius, align (left, center or right; x is that edge), max_width.
    wash: y, h, color, from and to (opacities 0 to 1, top to bottom).
    Positions are pixels from the top-left corner. qr draws the pod's tracking
    link. Use only words from podBannerTarget and from the user.
    """
    designPodBanner(input: PodBannerDesignInput!): PodBanner!
    "Change a template banner's choices and draw it again from the pod as it is now."
    updatePodBanner(id: ID!, input: PodBannerTemplateUpdate!): PodBanner!
    "Replace a custom banner's layout and draw it again."
    updatePodBannerDesign(id: ID!, design_json: String!): PodBanner!
    """
    Delete a banner from Banners. Its picture stays on the CDN, so a post
    already scheduled with it still goes out.
    """
    deletePodBanner(id: ID!): Boolean!
  }
`;
