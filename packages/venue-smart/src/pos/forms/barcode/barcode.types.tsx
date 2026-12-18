import { z } from 'zod';
import type { VenueSmartT } from '../../shared/copy';

/** A scanned or typed barcode. Any text may be looked up: only an empty one is refused. */
export const makeBarcodeSchema = (t: VenueSmartT) =>
  z.object({
    code: z.string().trim().min(1, t('venueSmartPos.scan.empty')),
  });

export type BarcodeValues = z.infer<ReturnType<typeof makeBarcodeSchema>>;
