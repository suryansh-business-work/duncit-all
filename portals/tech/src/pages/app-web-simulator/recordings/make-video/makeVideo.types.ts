import { z } from 'zod';

export const NAME_MAX = 120;

export const makeVideoSchema = (messages: { nameLength: string }) =>
  z.object({
    name: z.string().trim().min(2, messages.nameLength).max(NAME_MAX, messages.nameLength),
    preset: z.string(),
    aspect: z.string(),
    auto_edit: z.boolean(),
  });

export type MakeVideoForm = z.infer<ReturnType<typeof makeVideoSchema>>;

/** The server's own defaults, with the recording's title as the name. */
export const toMakeVideoForm = (title: string): MakeVideoForm => ({
  name: title.slice(0, NAME_MAX),
  preset: '1080P',
  aspect: '9:16',
  auto_edit: true,
});
