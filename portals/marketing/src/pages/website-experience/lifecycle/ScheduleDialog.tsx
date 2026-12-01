import { useTranslation } from '@duncit/app-settings';
import FormDialog from '../safeguards/FormDialog';
import type { ExperienceSystem } from '../system';
import ScheduleForm from './schedule-form';
import type { Lifecycle } from './useLifecycle';

interface Props {
  system: ExperienceSystem;
  lifecycle: Pick<Lifecycle, 'scheduling' | 'closeSchedule' | 'schedule' | 'busy'>;
}

/** Asks for the dates of the record that is being scheduled, whenever there is one. */
export default function ScheduleDialog({ system, lifecycle }: Readonly<Props>) {
  const { t } = useTranslation();
  const { scheduling, closeSchedule, schedule, busy } = lifecycle;
  if (!scheduling) return null;
  return (
    <FormDialog title={t('marketing.websiteExperience.scheduleTitle', { vars: { name: scheduling.name } })} onClose={closeSchedule}>
      <ScheduleForm record={scheduling} endRequired={system.kind === 'OCCASION'} busy={busy} onSubmit={(dates) => schedule(scheduling, dates)} onCancel={closeSchedule} />
    </FormDialog>
  );
}
