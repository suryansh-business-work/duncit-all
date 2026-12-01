import { useMemo } from 'react';
import { PageIntro, PortalTour, useFirstRunTour, type PortalTourStep } from '@duncit/ui';
import { useUserData } from '@duncit/user-context';
import { useTranslation } from '@duncit/shell';

const TOUR_ID = 'crm.moveLeads';

/** The page's intro and the tour a person sees the first time they open it (and from Start tour). */
export default function MoveLeadsGuide() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const { open, start, close } = useFirstRunTour(TOUR_ID, user?.user_id);
  const steps = useMemo<PortalTourStep[]>(
    () => [
      { anchor: 'move-leads-form', title: t('crm.moveLeads.tourFormTitle'), body: t('crm.moveLeads.tourFormBody') },
      { anchor: 'move-leads-table', title: t('crm.moveLeads.tourTableTitle'), body: t('crm.moveLeads.tourTableBody') },
    ],
    [t]
  );
  return (
    <>
      <PageIntro
        id={TOUR_ID}
        summary={t('crm.moveLeads.introSummary')}
        steps={[t('crm.moveLeads.introStep1'), t('crm.moveLeads.introStep2'), t('crm.moveLeads.introStep3')]}
        onStartTour={start}
        dismissible
      />
      <PortalTour open={open} steps={steps} onClose={close} />
    </>
  );
}
