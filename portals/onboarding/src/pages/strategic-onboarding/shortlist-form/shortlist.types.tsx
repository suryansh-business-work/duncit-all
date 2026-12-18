/** The server's own limits (strategic.shortlist.ts). */
export const SHORTLIST_LIMITS = { name: 120, note: 1000 } as const;

export interface ShortlistFormValues {
  name: string;
  note: string;
}
