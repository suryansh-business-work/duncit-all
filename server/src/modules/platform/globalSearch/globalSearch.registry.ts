import { CRM_SEARCH_PROVIDERS } from './providers/crm.providers';
import { DIRECTORY_SEARCH_PROVIDERS } from './providers/directory.providers';
import { OPERATIONS_SEARCH_PROVIDERS } from './providers/operations.providers';
import { PLATFORM_SEARCH_PROVIDERS } from './providers/platform.providers';
import type { SearchProvider } from './globalSearch.types';

/**
 * Every kind of record the header search can find, by area. Adding a console's
 * records means one entry in one of these files: which `<name>Table` list it
 * reads and where a row opens. Who may find it is NOT written here — the list's
 * own resolver decides, as it does for the console.
 */
export const SEARCH_PROVIDERS: readonly SearchProvider[] = [
  ...CRM_SEARCH_PROVIDERS,
  ...DIRECTORY_SEARCH_PROVIDERS,
  ...OPERATIONS_SEARCH_PROVIDERS,
  ...PLATFORM_SEARCH_PROVIDERS,
];

/**
 * Two providers under one key would put two groups under one React key and let
 * the AI plan name one and run the other, so a duplicate is caught at import
 * time rather than in a person's search box.
 */
const keys = new Set(SEARCH_PROVIDERS.map((provider) => provider.key));
if (keys.size !== SEARCH_PROVIDERS.length) {
  const dupes = SEARCH_PROVIDERS.map((provider) => provider.key).filter((key, index, all) => all.indexOf(key) !== index);
  throw new Error(`Duplicate global search provider key(s): ${dupes.join(', ')}`);
}
