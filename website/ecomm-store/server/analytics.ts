import { ANALYTICS_TAGS_GLOBAL, type StoreAnalyticsTags } from '../src/lib/analyticsTags';
import { serializeForScript } from '../src/app/ssr-contract';

import { askApi } from './api';

const TAGS_QUERY = /* GraphQL */ `
  query EcommAnalyticsTags {
    googleAnalyticsTag(site: ECOMM)
    storeSettings {
      meta_pixel_id
    }
  }
`;

interface TagsAnswer {
  googleAnalyticsTag: string | null;
  storeSettings: { meta_pixel_id: string };
}

/** The tags set for the store right now, or null when the API cannot say. */
export async function analyticsTags(): Promise<StoreAnalyticsTags | null> {
  const data = await askApi<TagsAnswer>(TAGS_QUERY);
  if (!data) return null;
  return { ga: data.googleAnalyticsTag ?? '', pixel: data.storeSettings.meta_pixel_id };
}

/**
 * The page with the tags written into its head, so every page the server sends
 * carries them. The JSON is escaped so no value can close the tag.
 */
export function withAnalyticsTags(html: string, tags: StoreAnalyticsTags | null): string {
  if (!tags) return html;
  const script = `<script>window.${ANALYTICS_TAGS_GLOBAL}=${serializeForScript(tags)}</script>`;
  // A function, so a `$` in a value is never read as a replacement pattern.
  return html.replace('</head>', () => `${script}\n  </head>`);
}
