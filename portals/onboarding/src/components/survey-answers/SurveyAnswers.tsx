import { useQuery } from '@apollo/client/react';
import { USER_SURVEY_RESPONSES, type SurveyKind, type UserSurveyResponse } from './queries';
import SurveyAnswerList from './SurveyAnswerList';

interface Props {
  userId: string;
  kind: SurveyKind;
  /** Heading above the answers. Omit to render the list bare. */
  title?: string;
}

/**
 * Read-only answers the applicant submitted in the Earn with Duncit survey for
 * one onboarding kind — the same block the meeting drawer, the meeting decision
 * dialog and the host review dialog all need.
 */
export default function SurveyAnswers({ userId, kind, title }: Readonly<Props>) {
  const { data, loading } = useQuery<{ userSurveyResponses: UserSurveyResponse[] }>(
    USER_SURVEY_RESPONSES,
    { variables: { user_id: userId }, skip: !userId, fetchPolicy: 'cache-and-network' },
  );
  const items = (data?.userSurveyResponses ?? [])
    .filter((r) => r.kind === kind)
    .flatMap((r) => r.items ?? []);

  return <SurveyAnswerList items={items} loading={loading} title={title} />;
}
