import { z } from 'zod';

export const fromSessionSchema = (messages: { sessionRequired: string }) =>
  z.object({ session_id: z.string().min(1, messages.sessionRequired) });

export type FromSessionForm = z.infer<ReturnType<typeof fromSessionSchema>>;
