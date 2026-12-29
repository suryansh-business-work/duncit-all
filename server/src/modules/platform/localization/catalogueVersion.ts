/**
 * How many times the localization store has been written by this process. The
 * cached catalogues (translationCatalogue.ts) remember the number they were
 * read at, so any write retires them. Its own file so the models can bump it
 * without importing the cache that reads them.
 */
let version = 0;

export const catalogueVersion = (): number => version;

export function bumpCatalogueVersion(): void {
  version += 1;
}
