import { useMutation } from '@apollo/client/react';
import { useConfirm } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { WRITE_SCRIPT, type GenerationProject } from '../../queries';
import RequestFormBody from './request.form';
import type { RequestForm } from './request.types';

interface Props {
  project: GenerationProject;
  reload: () => Promise<void>;
}

/** Asks AI for a script. One that is already written is replaced only when the person says so. */
export default function ScriptRequestSection({ project, reload }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { busy, run } = useSimulatorAction('SimulatorScriptRequest');
  const [write] = useMutation(WRITE_SCRIPT);

  const ask = async (input: RequestForm) => {
    const agreed =
      project.script.lines.length === 0 ||
      (await confirm({
        title: t('simulatorStudio.generation.replaceTitle'),
        message: t('simulatorStudio.generation.replaceMessage'),
        confirmLabel: t('simulatorStudio.generation.write'),
      }));
    if (!agreed) return;
    const result = await run('write', () => write({ variables: { id: project.id, input } }), t('simulatorStudio.generation.written'));
    if (result) await reload();
  };

  return (
    <SectionCard title={t('simulatorStudio.generation.request')} subtitle={t('simulatorStudio.generation.requestHint')}>
      <RequestFormBody busy={busy} onSubmit={ask} />
    </SectionCard>
  );
}
