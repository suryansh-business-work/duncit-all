import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClickstreamComponentHeatmap,
  ClickstreamHeatmap,
  ClickstreamHeatmapComparison,
  ClickstreamHeatmapList,
  QueryCompareClickstreamHeatmapsArgs,
  QueryGetClickstreamComponentHeatmapArgs,
  QueryGetClickstreamHeatmapArgs,
  QueryListClickstreamHeatmapsArgs,
} from '@duncit/gql-types';

const HEATMAP_FIELDS = `
  screen
  layout_key
  source
  columns
  rows
  rows_per_screen
  total
  max
  cells { x y kind count }
  scroll { band sessions reached_share }
  background { url expires_at width height captured_at }
`;

export const CLICKSTREAM_HEATMAP_LIST: TypedDocumentNode<{ listClickstreamHeatmaps: ClickstreamHeatmapList }, QueryListClickstreamHeatmapsArgs> = gql`
  query ClickstreamHeatmapList($screen: String, $filter: ClickstreamFilterInput, $limit: Int) {
    listClickstreamHeatmaps(screen: $screen, filter: $filter, limit: $limit) {
      heatmaps { screen layout_key touches platforms last_date }
    }
  }
`;

export const CLICKSTREAM_HEATMAP: TypedDocumentNode<{ getClickstreamHeatmap: ClickstreamHeatmap }, QueryGetClickstreamHeatmapArgs> = gql`
  query ClickstreamHeatmap($screen: String!, $layout_key: String, $kind: String, $filter: ClickstreamFilterInput) {
    getClickstreamHeatmap(screen: $screen, layout_key: $layout_key, kind: $kind, filter: $filter) {
      ${HEATMAP_FIELDS}
    }
  }
`;

export const CLICKSTREAM_COMPONENT_HEATMAP: TypedDocumentNode<
  { getClickstreamComponentHeatmap: ClickstreamComponentHeatmap },
  QueryGetClickstreamComponentHeatmapArgs
> = gql`
  query ClickstreamComponentHeatmap($screen: String!, $filter: ClickstreamFilterInput) {
    getClickstreamComponentHeatmap(screen: $screen, filter: $filter) {
      screen
      note
      components { component_id x y w h impressions clicks exposure_ms attention ignored }
    }
  }
`;

export const CLICKSTREAM_HEATMAP_COMPARE: TypedDocumentNode<
  { compareClickstreamHeatmaps: ClickstreamHeatmapComparison },
  QueryCompareClickstreamHeatmapsArgs
> = gql`
  query ClickstreamHeatmapCompare($screen: String!, $layout_key: String, $kind: String, $left: ClickstreamFilterInput!, $right: ClickstreamFilterInput!) {
    compareClickstreamHeatmaps(screen: $screen, layout_key: $layout_key, kind: $kind, left: $left, right: $right) {
      left { ${HEATMAP_FIELDS} }
      right { ${HEATMAP_FIELDS} }
      diff { x y kind count }
      note
    }
  }
`;
