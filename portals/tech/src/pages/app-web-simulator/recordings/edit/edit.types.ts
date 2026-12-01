import { z } from 'zod';

const TITLE_MIN = 2;
export const TITLE_MAX = 120;

export const editSchema = (messages: { titleLength: string }) =>
  z.object({
    title: z.string().trim().min(TITLE_MIN, messages.titleLength).max(TITLE_MAX, messages.titleLength),
    shared: z.boolean(),
  });

export type EditForm = z.infer<ReturnType<typeof editSchema>>;
