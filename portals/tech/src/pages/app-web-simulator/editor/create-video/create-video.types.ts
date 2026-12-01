import { z } from 'zod';
import type { SimulatorProjectInput } from '@duncit/gql-types';
import { NEW_ASPECT_KEY, PRESET_KEY } from '../labels';

export const NAME = { min: 2, max: 120 } as const;
export const MAX_RECORDINGS = 10;

/** The validation copy, passed in translated. */
export interface CreateVideoMessages {
  name: string;
  recordings: string;
  tooMany: string;
}

export const createVideoSchema = (messages: CreateVideoMessages) =>
  z.object({
    name: z.string().trim().min(NAME.min, messages.name).max(NAME.max, messages.name),
    recordings: z
      .array(z.object({ id: z.string(), title: z.string() }))
      .min(1, messages.recordings)
      .max(MAX_RECORDINGS, messages.tooMany),
    preset: z.enum(Object.keys(PRESET_KEY)),
    aspect: z.enum(Object.keys(NEW_ASPECT_KEY)),
    auto_edit: z.boolean(),
  });

export type CreateVideoForm = z.infer<ReturnType<typeof createVideoSchema>>;

export const BLANK_VIDEO: CreateVideoForm = { name: '', recordings: [], preset: '1080P', aspect: '9:16', auto_edit: true };

/** What the mutation takes: the recordings in the order they were picked. */
export const toProjectInput = ({ recordings, ...values }: CreateVideoForm): SimulatorProjectInput => ({
  ...values,
  recording_ids: recordings.map((recording) => recording.id),
});
