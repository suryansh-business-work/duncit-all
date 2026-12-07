import type { PublicSurvey, SurveyQuestion } from '../api';

/** A question as the API would send it, with only what a test cares about set. */
export const question = (qid: string, type: SurveyQuestion['type'], extra: Partial<SurveyQuestion> = {}): SurveyQuestion => ({
  qid,
  type,
  title: `Question ${qid}`,
  description: null,
  required: false,
  image_url: null,
  placeholder: null,
  options: [],
  min_value: null,
  max_value: null,
  scale_max: null,
  ...extra,
});

export const options = (...ids: string[]) => ids.map((oid) => ({ oid, label: `Option ${oid}`, image_url: null }));

export const survey = (extra: Partial<PublicSurvey> = {}): PublicSurvey => ({
  code: 'Ab12Cd34Ef',
  path: '/survey/for-venue/Ab12Cd34Ef',
  title: 'Venue survey',
  description: 'Tell us about your space',
  audience: 'VENUE',
  mode: 'UNAUTH',
  cover_image_url: null,
  show_progress: true,
  thank_you_title: '',
  thank_you_message: '',
  cta_label: null,
  cta_url: null,
  accepting: true,
  closed_reason: null,
  questions: [],
  ...extra,
});
