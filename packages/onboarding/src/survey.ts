/**
 * The onboarding survey shapes the server returns — category picker rows and the
 * `activeSurveyFor` survey — shared by the Host apply flow (@duncit/earn, used by
 * mWeb and the Partner app) and the native onboarding survey, so all three read
 * the same types.
 */
export type SurveyKind = 'VENUE' | 'HOST' | 'ECOMM' | 'CLUB_ADMIN';
export type SurveyQuestionType = 'SECTION' | 'MCQ' | 'TEXT' | 'TEXTAREA';
export type CategoryLevel = 'SUPER' | 'CATEGORY' | 'SUB';

export interface SurveyQuestion {
  qid: string;
  type: SurveyQuestionType;
  label: string;
  help?: string | null;
  required: boolean;
  multi: boolean;
  options: string[];
}

export interface ActiveSurvey {
  id: string;
  kind: SurveyKind;
  title: string;
  questions: SurveyQuestion[];
}

export interface CategoryOption {
  id: string;
  name: string;
  level: CategoryLevel;
  parent_id?: string | null;
  is_active?: boolean;
  sort_order?: number;
}
