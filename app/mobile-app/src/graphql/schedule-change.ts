import gql from 'graphql-tag';
import { ANSWER_SCHEDULE_CHANGE_SDL, MY_SCHEDULE_CHANGE_SDL } from '@duncit/utils';

/** A paid pod that moved: the guest's choice and their answer. The documents are shared with mWeb. */
export const MyScheduleChangeDocument = gql(MY_SCHEDULE_CHANGE_SDL);
export const AnswerScheduleChangeDocument = gql(ANSWER_SCHEDULE_CHANGE_SDL);
