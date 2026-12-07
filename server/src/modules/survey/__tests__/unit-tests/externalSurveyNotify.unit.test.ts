/**
 * What the External survey Slack post says about a response, and whose name
 * the emails greet: no database, Slack faked.
 */
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({ queueSlackAlert: jest.fn() }));

import { Types } from 'mongoose';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { announceExternalResponse, greetingName } from '../../external/externalSurvey.notify';
import type { IExternalSurvey, IExternalSurveyResponse } from '../../external/externalSurvey.model';

const slack = queueSlackAlert as jest.Mock;

const survey = {
  _id: new Types.ObjectId(),
  title: 'Host check-in',
  audience: 'HOST',
  mode: 'UNAUTH',
  questions: ['a', 'b', 'c', 'd', 'e'].map((qid) => ({ qid, type: 'LONG_TEXT', title: `Q-${qid}`, options: [] })),
} as unknown as IExternalSurvey;

const response = (over: Partial<IExternalSurveyResponse>) =>
  ({ _id: new Types.ObjectId(), answers: [], answered_count: 0, email: null, duration_seconds: null, completed_at: null, ...over }) as unknown as IExternalSurveyResponse;

describe('greetingName', () => {
  it('prefers the typed name, then the mailbox name, else nothing', () => {
    expect(greetingName({ name: ' Asha ', email: 'x@example.com' })).toBe('Asha');
    expect(greetingName({ name: '  ', email: 'asha.rao@example.com' })).toBe('asha.rao');
    expect(greetingName({ name: null, email: null })).toBe('');
  });
});

describe('announceExternalResponse', () => {
  it('quotes the first four answered questions, clipping long answers', () => {
    const long = 'x'.repeat(200);
    const r = response({
      answers: [
        { qid: 'a', value: long, values: [] },
        { qid: 'b', value: '', values: [] },
        { qid: 'c', value: 'short', values: [] },
        { qid: 'd', value: 'd', values: [] },
        { qid: 'e', value: 'e', values: [] },
      ] as never,
      answered_count: 4,
      duration_seconds: 20,
      completed_at: new Date('2026-12-07T10:00:00Z'),
    });
    announceExternalResponse(survey, r);
    const alert = slack.mock.calls[0][0];
    expect(alert.summary.split('\n')).toEqual([`Q-a: ${'x'.repeat(159)}…`, 'Q-c: short', 'Q-d: d', 'Q-e: e']);
    expect(alert.fields).toEqual(
      expect.arrayContaining([
        { label: 'email.slackAlert.field.answers', value: '4' },
        { label: 'email.slackAlert.field.duration', value: '1 min' },
      ])
    );
    expect(alert.at).toEqual(new Date('2026-12-07T10:00:00Z'));
  });

  it('leaves the duration blank when unknown and stamps the post now when no completion time is stored', () => {
    const before = Date.now();
    announceExternalResponse(survey, response({ duration_seconds: 150 }));
    announceExternalResponse(survey, response({}));
    expect(slack.mock.calls[0][0].fields).toEqual(expect.arrayContaining([{ label: 'email.slackAlert.field.duration', value: '3 min' }]));
    expect(slack.mock.calls[1][0].fields).toEqual(expect.arrayContaining([{ label: 'email.slackAlert.field.duration', value: null }]));
    expect(slack.mock.calls[1][0].at.getTime()).toBeGreaterThanOrEqual(before);
    expect(slack.mock.calls[1][0].summary).toBe('');
  });
});
