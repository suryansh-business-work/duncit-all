import { createContext, useContext } from 'react';

/** One row of a console's own results. */
export interface SearchExtraHit {
  id: string;
  title: string;
  subtitle?: string | null;
  /** A picture for the row; null draws the play icon in its place. */
  thumbnailUrl: string | null;
  /** A short figure at the end of the row, e.g. a video's length. */
  meta?: string;
  /** Where the row opens, inside the console. */
  path: string;
}

/**
 * Results a console fetches itself and shows above everything else, without
 * waiting for the records of the other consoles.
 */
export interface SearchExtraSource {
  id: string;
  /** The section's heading, already translated. */
  heading: string;
  /** What to say when the search fails, already translated. */
  failedMessage: string;
  /** Rows for what was typed, best first. Only ever what the person may open. */
  search: (text: string) => Promise<SearchExtraHit[]>;
}

const SearchExtraContext = createContext<SearchExtraSource | null>(null);

/** A console wraps its shell in this to add its own section to the header search. */
export const SearchExtraProvider = SearchExtraContext.Provider;

export const useSearchExtraSource = (): SearchExtraSource | null => useContext(SearchExtraContext);
