import { z } from 'zod';

/** A number is pointed at exactly one pushed application. */
export const makeAttachSchema = (required: string) => z.object({ app_id: z.string().min(1, required) });

export type AttachValues = z.infer<ReturnType<typeof makeAttachSchema>>;
