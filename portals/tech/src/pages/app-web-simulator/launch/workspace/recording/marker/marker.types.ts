import { z } from 'zod';

const LABEL_MAX = 80;

export const markerSchema = (messages: { required: string; tooLong: string }) =>
  z.object({ label: z.string().trim().min(1, messages.required).max(LABEL_MAX, messages.tooLong) });

export type MarkerValues = z.infer<ReturnType<typeof markerSchema>>;

export const BLANK_MARKER: MarkerValues = { label: '' };
