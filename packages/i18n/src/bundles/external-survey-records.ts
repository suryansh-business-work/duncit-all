import type { NestedCatalogue } from '../catalogue';

/**
 * A person's external survey answers where staff meet that person: the CRM
 * lead page's External Surveys tab (CRM portal and CRM app alike) and the
 * Admin user page. Only answers whose email was verified are shown.
 */
export const EXTERNAL_SURVEY_RECORDS_BUNDLE: NestedCatalogue = {
  externalSurveyRecords: {
    title: 'External surveys',
    tabLabel: 'External Surveys',
    leadSubtitle: 'Answers given on Duncit surveys with an email of this lead, confirmed with a code. Newest first.',
    userSubtitle: 'Answers given on Duncit surveys with this account’s email, confirmed with a code. Newest first.',
    leadEmpty: 'No verified survey answers for this lead’s emails yet.',
    userEmpty: 'No verified survey answers for this account’s email yet.',
    loadFailed: 'Could not load the survey answers.',
    answeredOn: 'Answered {date}',
    took: 'Took {time}',
    answeredCount: '{answered} of {total} answered',
    answeredBy: 'Answered as {name}',
    noQuestions: 'This survey has no questions to show any more.',
  },
};
