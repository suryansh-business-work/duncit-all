import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { EARN_JOURNEYS, earnBoxState, type EarnMeeting } from '@duncit/onboarding';
import { logs } from '@duncit/logs';

import { MyMeetingsDocument, type MyMeetingsResult } from '@/graphql/onboarding-survey';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import type { StudioVariant } from '@/studio/variant/studioVariants';

export type ApplicationStage = 'loading' | 'open' | 'meeting' | 'review';

export interface Application {
  stage: ApplicationStage;
  /** The booked onboarding meeting, while it is still to come. */
  meeting?: EarnMeeting;
  reload: () => void;
}

/**
 * Where this account's application to this studio stands, by the same rules as
 * the Duncit app's Earn page: nothing sent (`open`), a meeting booked, or under
 * review. Read again each time the page is come back to, so a booking just made
 * shows. When it cannot be read the page offers to apply: the server refuses a
 * second application anyway.
 */
export function useApplication(variant: StudioVariant): Application {
  const [meetings, setMeetings] = useState<readonly EarnMeeting[] | null>(null);

  const reload = useCallback(() => {
    fireAndForget(
      graphqlRequest<MyMeetingsResult>(MyMeetingsDocument, undefined, { auth: true })
        .then((data) => setMeetings(data.myMeetings))
        .catch((error: unknown) => {
          logs.mobileApp.error('studio-access', 'myMeetings', { error });
          setMeetings((last) => last ?? []);
        }),
    );
  }, []);
  useFocusEffect(reload);

  if (!meetings) return { stage: 'loading', reload };
  const journey = EARN_JOURNEYS.find((entry) => entry.nativeRoute === variant.applyRoute);
  const state = journey ? earnBoxState(journey, [], meetings) : undefined;
  if (state?.scheduledMeeting) return { stage: 'meeting', meeting: state.scheduledMeeting, reload };
  return { stage: state?.disabled ? 'review' : 'open', reload };
}
