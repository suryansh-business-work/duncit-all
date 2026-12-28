import type { DocRow, RegisterVenueValues, TaxDocTypes, TaxToggle } from './values';

export const TAX_TOGGLES: readonly TaxToggle[] = ['has_gstin', 'has_pan'];

/**
 * How the documents of a venue application are laid out. A switched-on tax id
 * adopts the first row of its document type, drawn beside the switch; every
 * other row is in the general list. A type given to one row is offered to no
 * other, the tax-id types never, and a new row starts on the first free type.
 */
export function venueDocumentPlan(
  values: Pick<RegisterVenueValues, 'documents' | TaxToggle>,
  docTypes: readonly string[],
  taxDocTypes: TaxDocTypes,
) {
  const { documents } = values;
  const taxRow = (toggle: TaxToggle) =>
    values[toggle] && taxDocTypes[toggle] ? documents.findIndex((doc) => doc.type === taxDocTypes[toggle]) : -1;
  const taxRows: Record<TaxToggle, number> = { has_gstin: taxRow('has_gstin'), has_pan: taxRow('has_pan') };
  const used = new Set([...documents.map((doc) => doc.type), taxDocTypes.has_gstin, taxDocTypes.has_pan]);
  return {
    taxRows,
    /** Whether the row is drawn beside a tax id's switch rather than in the list. */
    isTaxRow: (index: number) => index === taxRows.has_gstin || index === taxRows.has_pan,
    /** The types one row may take: its own, and every one nobody has. */
    typesFor: (current: string) => docTypes.filter((type) => type === current || !used.has(type)),
    /** What a new row starts on; none once every type has a document. */
    nextType: docTypes.find((type) => !used.has(type)),
  };
}

/** The rows a tax id's switch drops with it when it is turned off. */
export const taxDocumentRows = (documents: readonly DocRow[], type: string): number[] =>
  documents.flatMap((doc, index) => (doc.type === type ? [index] : []));

/** The other row already holding this very file, or none. A file that could not be hashed matches nothing. */
export const duplicateDocument = (documents: readonly DocRow[], hash: string | undefined, ownIndex: number) =>
  hash ? documents.find((doc, index) => index !== ownIndex && doc.hash === hash) : undefined;
