import { SurveyStepper as SharedSurveyStepper, type SurveyStepperProps } from '@duncit/earn';
import { useTranslation } from '../../i18n/useTranslation';
import { scrollPageTo } from '../../app/pageScroll';

export type { SurveyAnswerInput, SurveyAnswerState } from '@duncit/earn';

/** Each survey section is a page of its own: Next / Back opens it at the top. */
const scrollToTop = () => scrollPageTo(0);

/**
 * @duncit/earn's section-stepped survey (shared with the host-apply flow on mWeb
 * and the Partners portal) with mWeb's translator and page scroll plugged in.
 */
export default function SurveyStepper(props: Readonly<Omit<SurveyStepperProps, 't' | 'onStepChange'>>) {
  const { t } = useTranslation();
  return <SharedSurveyStepper {...props} t={t} onStepChange={scrollToTop} />;
}
