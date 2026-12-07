/**
 * The onboarding (internal) surveys' moments reaching the Survey Logs page and
 * the Internal survey Slack channel: a member answering in the app, staff
 * filling a lead's survey in the CRM, a share link being made and the person
 * answering it. Every hook is best-effort: a broken log never fails the answer.
 * Only Slack is faked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({ queueSlackAlert: jest.fn() }));

import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { logs } from '@observability/log';
import { SurveyModel, SurveyResponseModel } from '../../survey.model';
import { surveyService } from '../../survey.service';
import { leadSurveyService } from '../../leadSurvey.service';
import { onLeadSurveyFilled, onLeadSurveyLinkGenerated } from '../../external/internalSurveyHooks';
import { SurveyLogModel } from '../../external/surveyLog.model';

const slack = queueSlackAlert as jest.Mock;

/** The hooks run after the caller returns; wait for the row they write. */
async function logRow(filter: Record<string, unknown>) {
  for (let i = 0; i < 50; i += 1) {
    // eslint-disable-next-line no-await-in-loop -- polling a fire-and-forget write
    const row = await SurveyLogModel.findOne(filter).lean();
    if (row) return row;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`no log row for ${JSON.stringify(filter)}`);
}

async function seed() {
  const survey = await SurveyModel.collection.insertOne({ title: 'Venue onboarding', kind: 'VENUE', questions: [] });
  const lead = await VenueLeadModel.collection.insertOne({ venue_name: 'Blue Door Cafe', contacts: [] });
  return { surveyId: String(survey.insertedId), leadId: String(lead.insertedId) };
}

describe('internal survey hooks', () => {
  it('logs and posts a member’s app answer, counting only real answers', async () => {
    const { surveyId } = await seed();
    const user = await UserModel.collection.insertOne({ auth: { email: 'asha@example.com' }, profile: { first_name: 'Asha', last_name: 'Rao' } });
    const userId = String(user.insertedId);

    await surveyService.submit(userId, surveyId, [
      { qid: 'a', value: 'Yes' },
      { qid: 'b', value: '', values: ['x'] },
      { qid: 'c', value: null, values: [] },
    ]);

    const row = await logRow({ channel: 'INTERNAL', source: 'APP' });
    expect(row).toMatchObject({
      event: 'RESPONSE_SUBMITTED',
      survey_id: surveyId,
      survey_title: 'Venue onboarding',
      audience: 'VENUE',
      response_id: String((await SurveyResponseModel.findOne({ user_id: user.insertedId }).lean())?._id),
      respondent_name: 'Asha Rao',
      respondent_email: 'asha@example.com',
      user_id: userId,
    });
    expect(slack).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'ONBOARDING_INTERNAL_SURVEY_RESPONSE',
        reference: 'Venue onboarding',
        path: '/surveys/logs/internal',
        fields: expect.arrayContaining([{ label: 'email.slackAlert.field.answers', value: '2' }]),
      })
    );
  });

  it('names nobody when the member has no name or email on file', async () => {
    const { surveyId } = await seed();
    const userId = new Types.ObjectId().toString();
    await surveyService.submit(userId, surveyId, []);
    expect(await logRow({ source: 'APP' })).toMatchObject({ respondent_name: null, respondent_email: null, user_id: userId });
  });

  it('logs a CRM fill, a share link and the person answering it, with the lead’s name', async () => {
    const { surveyId, leadId } = await seed();
    const staffId = new Types.ObjectId().toString();

    await leadSurveyService.saveManual('VENUE_LEAD', leadId, surveyId, [{ qid: 'a', value: 'x' }], staffId);
    expect(await logRow({ source: 'CRM_MANUAL' })).toMatchObject({
      channel: 'INTERNAL',
      event: 'RESPONSE_SUBMITTED',
      respondent_name: 'Blue Door Cafe',
      lead_entity: 'VENUE_LEAD',
      lead_id: leadId,
      actor_id: staffId,
    });

    const link = await leadSurveyService.generateLink('VENUE_LEAD', leadId, surveyId, staffId);
    expect(await logRow({ event: 'LINK_GENERATED' })).toMatchObject({ source: 'CRM_LINK', response_id: link.id, survey_title: 'Venue onboarding', actor_id: staffId });

    const entry = await (await import('../../leadSurveyEntry.model')).LeadSurveyEntryModel.findById(link.id).lean<{ token: string }>();
    await leadSurveyService.submitByToken(entry?.token ?? '', [{ qid: 'a', value: 'mine' }]);
    expect(await logRow({ event: 'RESPONSE_SUBMITTED', source: 'CRM_LINK' })).toMatchObject({ actor_id: null, respondent_name: 'Blue Door Cafe' });
    expect(slack).toHaveBeenCalledTimes(2);
  });

  it('copes with a deleted survey, an unknown lead type and a missing lead', async () => {
    const leadless = { _id: new Types.ObjectId(), entity: 'PET_LEAD', lead_id: new Types.ObjectId(), survey_id: new Types.ObjectId() };
    onLeadSurveyFilled(leadless, 'CRM_MANUAL', null);
    expect(await logRow({ source: 'CRM_MANUAL' })).toMatchObject({ survey_title: '', audience: '', respondent_name: null });

    onLeadSurveyLinkGenerated({ ...leadless, entity: 'VENUE_LEAD' }, null);
    expect(await logRow({ event: 'LINK_GENERATED' })).toMatchObject({ respondent_name: null, lead_entity: 'VENUE_LEAD' });
  });

  it('never throws when the log write itself fails', async () => {
    const spy = jest.spyOn(SurveyModel, 'findById').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    expect(() => onLeadSurveyLinkGenerated({ _id: 'e', entity: 'VENUE_LEAD', lead_id: 'l', survey_id: 's' }, null)).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(logs.server.warn).toHaveBeenCalledWith('survey-log', 'lead-link', expect.objectContaining({ error: expect.any(Error) }));
    spy.mockRestore();
  });
});

describe('internal survey hooks — unnamed leads', () => {
  it('logs a lead with no name on file as nobody in particular', async () => {
    const survey = await SurveyModel.collection.insertOne({ title: 'Venue onboarding', kind: 'VENUE', questions: [] });
    const lead = await VenueLeadModel.collection.insertOne({ contacts: [] });
    onLeadSurveyFilled({ _id: new Types.ObjectId(), entity: 'VENUE_LEAD', lead_id: lead.insertedId, survey_id: survey.insertedId, answers: null }, 'CRM_LINK', null);
    expect(await logRow({ source: 'CRM_LINK' })).toMatchObject({ respondent_name: null, survey_title: 'Venue onboarding', lead_id: String(lead.insertedId) });
    expect(slack).toHaveBeenCalledWith(expect.objectContaining({ fields: expect.arrayContaining([{ label: 'email.slackAlert.field.answers', value: '0' }]) }));
  });
});
