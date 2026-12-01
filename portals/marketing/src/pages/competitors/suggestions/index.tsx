import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { SectionCard, type PortalTourStep } from '@duncit/ui';
import CompetitorsLayout from '../CompetitorsLayout';
import { useBusinesses } from '../useBusinesses';
import SuggestionsTable from './SuggestionsTable';

const tour = (t: Translate): PortalTourStep[] => [
  { anchor: 'competitors-business', title: t('marketing.competitors.tour.businessTitle'), body: t('marketing.competitors.tour.businessBody') },
  { anchor: 'competitors-suggestions', title: t('marketing.competitors.tour.suggestionsTitle'), body: t('marketing.competitors.tour.suggestionsBody') },
];

/** Marketing › Competitors › Suggestions: the action items, planned, assigned and finished here. */
export default function CompetitorsSuggestionsPage() {
  const { t } = useTranslation();
  const state = useBusinesses();
  return (
    <CompetitorsLayout
      id="suggestions"
      title={t('marketing.competitors.suggestions.title')}
      subtitle={t('marketing.competitors.suggestions.subtitle')}
      summary={t('marketing.competitors.suggestions.introSummary')}
      steps={[t('marketing.competitors.suggestions.introStep1'), t('marketing.competitors.suggestions.introStep2'), t('marketing.competitors.suggestions.introStep3')]}
      tour={tour(t)}
      state={state}
    >
      {state.business && (
        <div data-tour="competitors-suggestions">
          <SectionCard title={t('marketing.competitors.suggestions.listTitle')} subtitle={t('marketing.competitors.suggestions.listSubtitle', { vars: { business: state.business.name } })}>
            <SuggestionsTable businessId={state.business.id} />
          </SectionCard>
        </div>
      )}
    </CompetitorsLayout>
  );
}
