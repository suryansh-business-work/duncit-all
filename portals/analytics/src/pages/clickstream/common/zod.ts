import { z } from 'zod';

/**
 * A number field that may be left empty. The number fields hold NaN for an
 * empty box (see NumberField), and Zod's plain number refuses NaN with its
 * own English message, so a field whose blank means "not set" — or whose
 * bounds a refinement checks with the form's own words — takes this instead.
 */
export const numberOrBlank = () => z.union([z.number(), z.nan()]);
