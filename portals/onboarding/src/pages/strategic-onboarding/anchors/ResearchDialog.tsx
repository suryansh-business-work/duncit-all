import { useMutation } from '@apollo/client/react';
import { notifySuccess } from '@duncit/dialogs';
import { attempt, useStrategicTranslation } from '@duncit/strategic-network';
import { SCHEDULE_STRATEGIC_RESEARCH, START_STRATEGIC_RESEARCH } from '../queries';
import { NO_REPEAT, ResearchForm, toResearchInput, type ResearchFormValues } from '../research-form';

interface Props {
  anchors: ReadonlyArray<{ id: string; name: string }>;
  onClose: () => void;
  onStarted: (ids: string[]) => void;
}

/** Starts the research, then sets it to repeat when asked. The research goes on at the server whether or not the repeat could be saved. */
export default function ResearchDialog({ anchors, onClose, onStarted }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const [start] = useMutation(START_STRATEGIC_RESEARCH);
  const [schedule] = useMutation(SCHEDULE_STRATEGIC_RESEARCH);
  const ids = anchors.map((anchor) => anchor.id);

  const submit = async (values: ResearchFormValues) => {
    const input = toResearchInput(values);
    if (!(await attempt(() => start({ variables: { anchor_ids: ids, input } })))) return;
    notifySuccess(t('strategic.actions.researchStarted', { count: ids.length }));
    if (values.every_days !== NO_REPEAT) {
      const every_days = Number(values.every_days);
      const saved = await attempt(() => Promise.all(ids.map((anchor_id) => schedule({ variables: { anchor_id, every_days, input } }))));
      if (saved) notifySuccess(t('strategic.schedules.saved', { vars: { days: every_days } }));
    }
    onStarted(ids);
  };

  return <ResearchForm names={anchors.map((anchor) => anchor.name)} onClose={onClose} onSubmit={submit} />;
}
