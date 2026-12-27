import type { StoreHomeSection } from '../../../graphql/catalog';

/** What every section renderer takes. */
export interface SectionProps {
  section: StoreHomeSection;
  /** This section's heading is the page's h1 (a PAGE_INTRO opening a page with no title of its own). */
  pageTitle?: boolean;
}
