import { z } from 'zod';
import type { SimulatorRecordingStartInput } from '@duncit/gql-types';

const PRESETS = ['720P', '1080P', '1440P', '2160P'] as const;
const ASPECTS = ['DEVICE', '9:16', '16:9', '1:1', '4:5'] as const;
const FRAME_RATES = ['24', '30', '60'] as const;
const TITLE_MAX = 120;

export const startSchema = (messages: { titleLong: string }) =>
  z.object({
    title: z.string().trim().max(TITLE_MAX, messages.titleLong),
    preset: z.enum(PRESETS),
    aspect: z.enum(ASPECTS),
    fps: z.enum(FRAME_RATES),
  });

export type StartValues = z.infer<ReturnType<typeof startSchema>>;

export const BLANK_START: StartValues = { title: '', preset: '1080P', aspect: 'DEVICE', fps: '30' };

export const toStartInput = ({ title, preset, aspect, fps }: StartValues): SimulatorRecordingStartInput => ({ title, preset, aspect, fps: Number(fps) });
