/** The categories duncit.com/search groups its results by, in the order the page lists them. */
export const WEBSITE_SEARCH_KINDS = [
  'PODS',
  'CLUBS',
  'VENUES',
  'HOSTS',
  'PRODUCTS',
  'SOLUTIONS',
  'FAQS',
  'BLOGS',
  'NEWS',
  'CAREERS',
  'POLICIES',
] as const;

export type WebsiteSearchKind = (typeof WEBSITE_SEARCH_KINDS)[number];

/** One public thing the search found. Empty strings where a kind has nothing to say. */
export interface WebsiteSearchHit {
  id: string;
  title: string;
  snippet: string;
  /** The absolute address of the public page it opens. */
  url: string;
  image_url: string;
  /** Where it is: an area or a city. */
  place: string;
  /** ISO start of a pod; '' for everything else. */
  starts_at: string;
}

export interface WebsiteSearchFound {
  total: number;
  hits: WebsiteSearchHit[];
}

export interface WebsiteSearchUrls {
  websiteUrl: string;
  mwebUrl: string;
  ecommUrl: string;
}

export interface WebsiteSearchContext {
  /** The words typed; every one of them must be found. */
  words: string[];
  limit: number;
  urls: WebsiteSearchUrls;
}

export type WebsiteSearchProvider = (context: WebsiteSearchContext) => Promise<WebsiteSearchFound>;
