import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  SurveyLogModel,
  type ISurveyLog,
  type SurveyLogChannel,
  type SurveyLogEvent,
  type SurveyLogSource,
} from './surveyLog.model';

export interface SurveyLogEntry {
  channel: SurveyLogChannel;
  event: SurveyLogEvent;
  source: SurveyLogSource;
  survey_id?: string | null;
  survey_title?: string | null;
  audience?: string | null;
  response_id?: string | null;
  respondent_name?: string | null;
  respondent_email?: string | null;
  user_id?: string | null;
  lead_entity?: string | null;
  lead_id?: string | null;
  actor_id?: string | null;
  detail?: string | null;
}

const toPub = (d: ISurveyLog) => ({
  id: String(d._id),
  channel: d.channel,
  event: d.event,
  source: d.source,
  survey_id: d.survey_id ?? null,
  survey_title: d.survey_title,
  audience: d.audience ?? null,
  response_id: d.response_id ?? null,
  respondent_name: d.respondent_name ?? null,
  respondent_email: d.respondent_email ?? null,
  user_id: d.user_id ?? null,
  lead_entity: d.lead_entity ?? null,
  lead_id: d.lead_id ?? null,
  actor_id: d.actor_id ?? null,
  detail: d.detail ?? null,
  created_at: d.created_at.toISOString(),
});

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['survey_title', 'respondent_name', 'respondent_email', 'detail'],
  sortFields: { created_at: 'created_at', event: 'event', source: 'source', survey_title: 'survey_title', audience: 'audience' },
  filterFields: {
    event: { type: 'enum' },
    source: { type: 'enum' },
    audience: { type: 'enum' },
    survey_title: { type: 'string' },
    respondent_email: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const surveyLogService = {
  /**
   * Write one log row. Never throws: every caller has already saved what the
   * row describes, and a failed log must never fail a survey answer.
   */
  async record(entry: SurveyLogEntry): Promise<void> {
    try {
      await SurveyLogModel.create(entry);
    } catch (error) {
      logs.server.warn('survey-log', 'record', { error, event: entry.event, channel: entry.channel });
    }
  },

  /** One channel's log page; the two channels never mix on one table. */
  async table(channel: SurveyLogChannel, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ISurveyLog>(SurveyLogModel, { channel }, input, TABLE_CONFIG);
    return { rows: docs.map(toPub), total, page, page_size };
  },
};
