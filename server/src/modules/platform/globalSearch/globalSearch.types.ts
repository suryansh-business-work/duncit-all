/**
 * One searchable kind of record in the header's global search.
 *
 * A provider does not query the database. It names a `<name>Table` GraphQL read
 * the console already uses for that list, and the search runs that read AS the
 * signed-in person (executeAsUser). So the resolver's own role, scope and
 * ownership checks decide what comes back: a person who cannot open a list in
 * its console cannot find a row of it through the search either, and a new rule
 * on a table reaches the search with no second place to keep in step.
 */

/** A row as the provider's `select` returns it. */
export type SearchRow = Record<string, unknown>;

export interface SearchProvider {
  /** Stable id, `<portal>.<entity>` (e.g. `crm.venueLead`). Also the React key of its group. */
  key: string;
  /** `PORTAL_REGISTRY` key of the console a result opens in. */
  portal: string;
  /**
   * Group heading key (`shell.globalSearch.entity.<entityKey>`). The client
   * translates it, `entityLabel` is the English fallback the server also sends.
   */
  entityKey: string;
  entityLabel: string;
  /**
   * The Query field. Must end in `Table`, take `query: TableQueryInput` and
   * declare no other required argument — a unit test checks every provider
   * against the live schema.
   */
  table: string;
  /**
   * Fields read from each row, GraphQL selection syntax (`id venue_name city`,
   * nested `contacts { name phone }` is fine). Plain stored fields only: a field
   * with its own resolver costs a lookup per row.
   */
  select: string;
  /** The result's headline. A row with no title is dropped. */
  title: (row: SearchRow) => string | null | undefined;
  /** One line under the headline: what tells two similar rows apart. */
  subtitle?: (row: SearchRow) => string | null | undefined;
  /**
   * Where the row opens, relative to the portal's address and starting with `/`.
   * Null when this row has no page of its own, then the result is dropped.
   */
  path: (row: SearchRow) => string | null | undefined;
  /**
   * Words that make the AI search pick this provider ("lead", "venue lead",
   * "order"…), lower case. Never shown.
   */
  keywords?: readonly string[];
}

/** What one result carries to the client. No row data beyond these four lines. */
export interface SearchHit {
  provider: string;
  portal: string;
  title: string;
  subtitle: string | null;
  /** Portal-relative path, starts with `/`. */
  path: string;
  id: string;
}
