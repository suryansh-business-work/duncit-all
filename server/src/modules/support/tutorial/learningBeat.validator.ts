import { z } from 'zod';
import { bool, filled, finite, gte, int, lte, matches, maxLen, minLen, num, obj, shape, str, trim } from '@utils/zod-fields';
import { TUTORIAL_LANGUAGES } from './tutorial.model';
import {
  MAX_BEAT_SEC,
  SESSION_ID_MAX,
  SESSION_ID_MIN,
  SESSION_ID_PATTERN,
  SPEED_MAX,
  SPEED_MIN,
} from './learning.constants';

/** The longest video time a position can name: a day. */
const MAX_POSITION_SEC = 86_400;

const seconds = (max: number, message: string) => num(finite().check(gte(0, message), lte(max, message)), { required: message });
const optionalSeconds = (message: string) => num(finite().check(gte(0, message), lte(MAX_POSITION_SEC, message)).nullable().optional());

/** A seek names where it left and where it landed, or neither. */
const SEEK_TESTS = [
  {
    message: 'A seek needs both where it left and where it landed',
    test: (value: Record<string, unknown>) => (value.seek_from_sec == null) === (value.seek_to_sec == null),
  },
];

/**
 * One heartbeat from the player: where it is, how much it played and how long
 * the clock ran since the last one. Out-of-range figures are refused, not
 * trimmed: a player that sends them is broken and should say so.
 */
export const learningHeartbeatSchema = obj(
  shape(
    {
      tutorial_id: str(z.string().check(filled('Say which video this is')), { required: 'Say which video this is', transforms: [trim] }),
      session_id: str(
        z
          .string()
          .check(
            minLen(SESSION_ID_MIN, 'The session id is too short'),
            maxLen(SESSION_ID_MAX, 'The session id is too long'),
            matches(SESSION_ID_PATTERN, 'The session id may hold letters, digits, dashes and underscores')
          ),
        { required: 'Send the player’s session id', transforms: [trim] }
      ),
      seq: num(finite().check(int('seq must be a whole number'), gte(0, 'seq cannot be negative'), lte(10_000_000, 'seq is too large')), {
        required: 'Send the beat number',
      }),
      position_sec: seconds(MAX_POSITION_SEC, 'position_sec must be between 0 and a day'),
      played_sec: seconds(MAX_BEAT_SEC, `played_sec must be between 0 and ${MAX_BEAT_SEC}`),
      wall_sec: seconds(MAX_BEAT_SEC, `wall_sec must be between 0 and ${MAX_BEAT_SEC}`),
      speed: num(finite().check(gte(SPEED_MIN, `speed must be between ${SPEED_MIN} and ${SPEED_MAX}`), lte(SPEED_MAX, `speed must be between ${SPEED_MIN} and ${SPEED_MAX}`)), {
        required: 'Send the playback speed',
      }),
      muted: bool(z.boolean().nullable().optional()),
      tab_hidden: bool(z.boolean().nullable().optional()),
      language: str(z.enum(TUTORIAL_LANGUAGES).nullable().optional(), { oneOf: TUTORIAL_LANGUAGES }),
      seek_from_sec: optionalSeconds('seek_from_sec must be between 0 and a day'),
      seek_to_sec: optionalSeconds('seek_to_sec must be between 0 and a day'),
      ended: bool(z.boolean().nullable().optional()),
    },
    { tests: SEEK_TESTS }
  )
);

export type LearningHeartbeatInput = z.infer<typeof learningHeartbeatSchema>;
