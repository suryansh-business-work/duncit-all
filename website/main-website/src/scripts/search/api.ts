import { postGraphql } from '@duncit/brand/widgets/dom';
import type { SearchKind } from '../../lib/search-page';

export interface SearchHit {
  id: string;
  title: string;
  snippet: string;
  url: string;
  image_url: string;
  place: string;
  starts_at: string;
}

export interface SearchGroup {
  kind: SearchKind;
  total: number;
  hits: SearchHit[];
}

export interface SearchResult {
  total: number;
  groups: SearchGroup[];
  failed: SearchKind[];
}

/** Results of one category shown when it is read further: the API's own ceiling. */
export const CATEGORY_LIMIT = 48;

const QUERY = `
  query WebsiteSearch($query: String!, $kind: WebsiteSearchKind, $limit: Int) {
    websiteSearch(query: $query, kind: $kind, limit: $limit) {
      total
      failed
      groups {
        kind
        total
        hits {
          id
          title
          snippet
          url
          image_url
          place
          starts_at
        }
      }
    }
  }
`;

export async function searchWebsite(url: string, query: string, kind?: SearchKind): Promise<SearchResult> {
  const payload = await postGraphql<{ websiteSearch: SearchResult }>(url, QUERY, {
    query,
    kind: kind ?? null,
    limit: kind ? CATEGORY_LIMIT : null,
  });
  if (!payload.data?.websiteSearch) throw new Error(payload.errors?.[0]?.message ?? 'websiteSearch answered without data');
  return payload.data.websiteSearch;
}
