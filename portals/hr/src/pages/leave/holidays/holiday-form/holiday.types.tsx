import type { HolidayValues } from '@duncit/forms/schemas';
import type { HolidayRecord } from '../../queries';

export type HolidayFormValues = HolidayValues;

export interface HolidayFormProps {
  /** The holiday being renamed or moved, or null when adding one. */
  holiday: HolidayRecord | null;
  /** Resolves true once saved. */
  onSubmit: (values: HolidayFormValues) => Promise<boolean>;
  onCancel: () => void;
}
