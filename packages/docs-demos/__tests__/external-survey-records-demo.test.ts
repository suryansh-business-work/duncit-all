import { describe, expect, it } from 'vitest';
import { externalSurveyRecordsDemos } from '../src/demos/utils/external-survey-records';

/** The External Surveys demos the Tech portal's Package Documentation runs: what each says for its mock and for an edited one. */

const [answers, response] = externalSurveyRecordsDemos;
const run = <M,>(demo: (typeof externalSurveyRecordsDemos)[number], mock: M) => (demo.compute as (m: M) => Record<string, unknown>)(mock);

describe('external-survey-records demos', () => {
  it('words every answer of the sample', () => {
    expect(run(answers, answers.mock).answers).toEqual(['Yes', 'Not answered', 'Yoga, Pottery', 'day 2026-12-20']);
  });

  it('names the audience, dates the response and gives the time taken', () => {
    expect(run(response, response.mock)).toEqual({ audience: 'Venues', dated: '2026-12-05T10:00:00.000Z', took_ms: 125_000 });
  });

  it('dates an unfinished response by when it began, drops an unknown time, and reads an unknown audience as Everyone', () => {
    expect(run(response, { audience: 'PARTNER', completed_at: null, created_at: '2026-12-05T09:58:00.000Z', duration_seconds: -1 })).toEqual({
      audience: 'Everyone',
      dated: '2026-12-05T09:58:00.000Z',
      took_ms: null,
    });
  });
});
