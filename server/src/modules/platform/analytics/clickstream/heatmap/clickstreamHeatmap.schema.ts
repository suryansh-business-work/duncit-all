/** Clickstream & Behaviour › Heatmaps. */
export const clickstreamHeatmapTypeDefs = /* GraphQL */ `
  type ClickstreamHeatmapSummary {
    screen: String!
    "layout version | device class | orientation — heatmaps of different layouts are never merged."
    layout_key: String!
    touches: Int!
    platforms: [String!]!
    last_date: String!
  }

  type ClickstreamHeatmapList {
    period: ClickstreamPeriod!
    heatmaps: [ClickstreamHeatmapSummary!]!
  }

  type ClickstreamHeatmapCell {
    "Column, 0 to columns − 1."
    x: Int!
    "Row from the top of the page, 0 to rows − 1."
    y: Int!
    "TAP, RAGE, DEAD, GESTURE, ERROR (or DIFF in a comparison)."
    kind: String!
    count: Int!
  }

  type ClickstreamScrollBand {
    band: Int!
    sessions: Int!
    "Share of sessions that scrolled at least this far."
    reached_share: Float!
  }

  type ClickstreamHeatmapBackground {
    "A ten-minute link to the reference screenshot (taken on staging with a test account)."
    url: String!
    expires_at: String!
    width: Int!
    height: Int!
    captured_at: String!
  }

  type ClickstreamHeatmap {
    period: ClickstreamPeriod!
    screen: String!
    layout_key: String!
    "ROLLUP (precomputed, kept a year) or RAW (straight from touches, kept 30 days)."
    source: String!
    columns: Int!
    rows: Int!
    rows_per_screen: Int!
    total: Int!
    max: Int!
    cells: [ClickstreamHeatmapCell!]!
    scroll: [ClickstreamScrollBand!]!
    background: ClickstreamHeatmapBackground
  }

  type ClickstreamComponentBox {
    component_id: String!
    x: Float
    y: Float
    w: Float
    h: Float
    impressions: Int!
    clicks: Int!
    exposure_ms: Float!
    "Time in view weighted by visibility — a proxy, not eye tracking."
    attention: Float!
    ignored: Boolean!
  }

  type ClickstreamComponentHeatmap {
    period: ClickstreamPeriod!
    screen: String!
    note: String!
    components: [ClickstreamComponentBox!]!
  }

  type ClickstreamHeatmapComparison {
    left: ClickstreamHeatmap!
    right: ClickstreamHeatmap!
    diff: [ClickstreamHeatmapCell!]!
    note: String!
  }

  type ClickstreamHeatmapGeneration {
    days: [String!]!
    cells: Int!
    scroll_bands: Int!
  }

  extend type Query {
    "Screens and layouts that have heatmaps in the period, busiest first."
    listClickstreamHeatmaps(screen: String, filter: ClickstreamFilterInput, limit: Int): ClickstreamHeatmapList!
    "One screen's heatmap. kind: TAP, RAGE, DEAD, GESTURE or ERROR (all when left out). segment: signed_in or anonymous."
    getClickstreamHeatmap(screen: String!, layout_key: String, kind: String, device_type: String, segment: String, filter: ClickstreamFilterInput): ClickstreamHeatmap!
    "Exposure, attention proxy and ignored components on one screen."
    getClickstreamComponentHeatmap(screen: String!, filter: ClickstreamFilterInput): ClickstreamComponentHeatmap!
    "The same screen and layout under two filters (platforms, versions or periods), with the difference."
    compareClickstreamHeatmaps(screen: String!, layout_key: String, kind: String, left: ClickstreamFilterInput!, right: ClickstreamFilterInput!): ClickstreamHeatmapComparison!
  }

  extend type Mutation {
    "Recomputes the heatmap rollup for the days of a range (at most 31). Needs Heatmap Processing."
    generateClickstreamHeatmap(from: String!, to: String!): ClickstreamHeatmapGeneration!
    "Uses the screen of one of your staging simulator sessions as the heatmap's reference picture."
    captureClickstreamHeatmapBackground(session_id: ID!, screen: String!, platform: String!, layout_key: String!): ClickstreamHeatmapBackground
  }
`;
