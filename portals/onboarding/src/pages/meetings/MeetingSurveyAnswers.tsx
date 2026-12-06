import { SurveyAnswerList, SurveyAnswers } from '../../components/survey-answers';
import type { OnboardingMeeting } from './queries';

interface Props {
  meeting: OnboardingMeeting;
}

/**
 * What the applicant answered, wherever it lives. A website guest has no
 * account to read responses from, so their answers ride on the meeting row; an
 * account-backed booking reads the user's own responses. A row with neither
 * (an old meeting whose user was removed) shows nothing rather than a lookup
 * for an empty id.
 */
export default function MeetingSurveyAnswers({ meeting }: Readonly<Props>) {
  if (meeting.is_guest) return <SurveyAnswerList items={meeting.guest_survey_answers ?? []} />;
  if (!meeting.user_id) return null;
  return <SurveyAnswers userId={meeting.user_id} kind={meeting.kind} />;
}
