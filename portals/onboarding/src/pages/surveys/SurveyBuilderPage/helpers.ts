import { isOnboardingKind } from '../../../utils/onboardingKinds';
import type { QuestionType, SurveyKind } from '../queries';
import type { DraftQuestion } from '../QuestionCard';

export const blankByType = (type: QuestionType): DraftQuestion => ({ type, label: '', help: '', required: false, multi: false, options: type === 'MCQ' ? [''] : [] });
export const initialKind = (raw: string | null): SurveyKind => (isOnboardingKind(raw) ? raw : 'VENUE');
