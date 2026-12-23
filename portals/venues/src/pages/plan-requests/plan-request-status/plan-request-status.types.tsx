import { z } from 'zod';
import type { VenuePlanRequestStatus } from '@duncit/gql-types';
import type { useTranslation } from '@duncit/shell';
import { PLAN_REQUEST_STATUSES } from '../labels';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The server keeps this much of a team note (`NOTE_MAX` in venuePlanRequest.validator.ts). */
export const PLAN_REQUEST_NOTE_MAX = 1000;

/** Where the team has taken a request, and an optional note only the team reads. */
export const buildPlanRequestStatusSchema = (t: Translate) =>
  z.object({
    status: z.enum(PLAN_REQUEST_STATUSES),
    note: z
      .string()
      .trim()
      .max(PLAN_REQUEST_NOTE_MAX, t('venuePlanRequests.console.dialog.noteMax', { vars: { max: PLAN_REQUEST_NOTE_MAX } })),
  });

export interface PlanRequestStatusFormValues {
  status: VenuePlanRequestStatus;
  note: string;
}

export interface PlanRequestStatusFormProps {
  /** Who sent the request, for the title. The dialog is open while this is set. */
  name: string | null;
  /** What the request holds now; the form starts from it. */
  initial: PlanRequestStatusFormValues;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (values: PlanRequestStatusFormValues) => void | Promise<void>;
}
