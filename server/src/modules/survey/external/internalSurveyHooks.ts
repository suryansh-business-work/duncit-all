import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { SurveyModel } from '../survey.model';
import { recordInternalResponse } from './externalSurvey.notify';
import { surveyLogService } from './surveyLog.service';

/**
 * The onboarding (internal) surveys' moments, for the Survey Logs page and the
 * Internal survey Slack channel. Called after the answer is saved; every hook
 * is best-effort and never throws, so a log or Slack outage cannot fail a
 * person's survey.
 */

interface SurveyRef {
  title: string;
  kind: string;
}

async function surveyRef(surveyId: unknown): Promise<SurveyRef> {
  const s = await SurveyModel.findById(surveyId).select('title kind').lean<{ title?: string; kind?: string }>();
  return { title: s?.title ?? '', kind: s?.kind ?? '' };
}

async function leadName(entity: string, leadId: unknown): Promise<string> {
  const type = entity as CrmLeadEntityType;
  const model = LEAD_MODELS[type];
  if (!model) return '';
  const lead = await model.collection.findOne({ _id: leadId as never }, { projection: { [LEAD_NAME_FIELDS[type]]: 1 } });
  return lead ? String(lead[LEAD_NAME_FIELDS[type]] ?? '') : '';
}

const safely = (what: string, run: () => Promise<void>): void => {
  run().catch((error) => logs.server.warn('survey-log', what, { error }));
};

/** A member answered the onboarding survey in the app (or mWeb) gate. */
export function onAppSurveySubmitted(userId: string, surveyId: string, responseId: string, answered: number): void {
  safely('app-submit', async () => {
    const [survey, user] = await Promise.all([
      surveyRef(surveyId),
      UserModel.findById(userId).select('profile.first_name profile.last_name auth.email').lean<{
        profile?: { first_name?: string | null; last_name?: string | null };
        auth?: { email?: string | null };
      }>(),
    ]);
    const name = [user?.profile?.first_name, user?.profile?.last_name].filter(Boolean).join(' ').trim();
    await recordInternalResponse({
      source: 'APP',
      survey_id: surveyId,
      survey_title: survey.title,
      kind: survey.kind,
      entity_id: responseId,
      respondent_name: name || null,
      respondent_email: user?.auth?.email ?? null,
      user_id: userId,
      answered,
    });
  });
}

export interface LeadEntryRef {
  _id: unknown;
  entity: string;
  lead_id: unknown;
  survey_id: unknown;
  answers?: readonly unknown[] | null;
}

/** A CRM lead's onboarding survey was filled: by staff (CRM_MANUAL) or by the person from a link (CRM_LINK). */
export function onLeadSurveyFilled(entry: LeadEntryRef, source: 'CRM_MANUAL' | 'CRM_LINK', actorId: string | null): void {
  safely('lead-fill', async () => {
    const [survey, name] = await Promise.all([surveyRef(entry.survey_id), leadName(entry.entity, entry.lead_id)]);
    await recordInternalResponse({
      source,
      survey_id: String(entry.survey_id),
      survey_title: survey.title,
      kind: survey.kind,
      entity_id: String(entry._id),
      respondent_name: name || null,
      lead_entity: entry.entity,
      lead_id: String(entry.lead_id),
      actor_id: actorId,
      answered: entry.answers?.length ?? 0,
    });
  });
}

/** Staff made a share link of a lead's onboarding survey. Logged only; nobody has answered yet. */
export function onLeadSurveyLinkGenerated(entry: LeadEntryRef, actorId: string | null): void {
  safely('lead-link', async () => {
    const [survey, name] = await Promise.all([surveyRef(entry.survey_id), leadName(entry.entity, entry.lead_id)]);
    await surveyLogService.record({
      channel: 'INTERNAL',
      event: 'LINK_GENERATED',
      source: 'CRM_LINK',
      survey_id: String(entry.survey_id),
      survey_title: survey.title,
      audience: survey.kind,
      response_id: String(entry._id),
      respondent_name: name || null,
      lead_entity: entry.entity,
      lead_id: String(entry.lead_id),
      actor_id: actorId,
    });
  });
}
