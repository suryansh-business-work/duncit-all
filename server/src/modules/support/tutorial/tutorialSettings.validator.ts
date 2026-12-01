import { z } from 'zod';
import { arr, bool, finite, gte, int, lte, minItems, num, obj, shape, str } from '@utils/zod-fields';
import { UPLOAD_STORAGES } from '@modules/platform/upload/mediaStore';
import { UPLOAD_MAX_BYTES } from '@modules/platform/upload/uploadLimits';
import { TUTORIAL_MAX_DURATION_SEC } from './tutorial.validator';
import { TUTORIAL_VIDEO_FORMATS } from './tutorialSettings.model';

/** The upload route's own ceiling — a higher cap would be a promise the proxy breaks. */
export const TUTORIAL_MAX_VIDEO_MB = UPLOAD_MAX_BYTES / (1024 * 1024);

const flag = () => bool(z.boolean(), { required: true });

export const tutorialSettingsInputSchema = obj(
  shape({
    video_storage: str(z.enum(UPLOAD_STORAGES), { oneOf: UPLOAD_STORAGES, required: true }),
    max_video_mb: num(finite().check(int(), gte(1), lte(TUTORIAL_MAX_VIDEO_MB)), { required: true }),
    allowed_video_formats: arr(
      z.array(z.enum(TUTORIAL_VIDEO_FORMATS)).check(minItems(1, 'Allow at least one video format')),
      { required: true }
    ),
    min_duration_sec: num(finite().check(int(), gte(0), lte(TUTORIAL_MAX_DURATION_SEC)), { required: true }),
    max_duration_sec: num(finite().check(int(), gte(1), lte(TUTORIAL_MAX_DURATION_SEC)), { required: true }),
    require_vertical: flag(),
    require_thumbnail: flag(),
    require_description: flag(),
    allow_comments: flag(),
    allow_share: flag(),
    allow_download: flag(),
    allow_save: flag(),
    allow_rating: flag(),
    allow_report: flag(),
    show_insights: flag(),
  })
).refine((value) => value.min_duration_sec <= value.max_duration_sec, {
  message: 'The shortest length cannot be more than the longest',
  path: ['min_duration_sec'],
});

export type TutorialSettingsInput = z.infer<typeof tutorialSettingsInputSchema>;
