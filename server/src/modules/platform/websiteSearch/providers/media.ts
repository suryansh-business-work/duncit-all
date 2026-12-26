/** The first https picture among a record's candidates; '' when it has none. */
export const picture = (...candidates: (string | null | undefined)[]): string =>
  candidates.find((url) => url?.startsWith('https://')) ?? '';
