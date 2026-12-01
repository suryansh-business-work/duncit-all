import { useMutation } from '@apollo/client/react';
import type { SimulatorScriptInput } from '@duncit/gql-types';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useSimulatorAction } from '../../../shared/useSimulatorAction';
import { SAVE_SCRIPT, type GenerationProject } from '../../queries';
import ScriptFormBody from './script.form';

interface Props {
  project: GenerationProject;
  reload: () => Promise<void>;
  onUnsaved: (unsaved: boolean) => void;
}

/** The script, to read and correct. Saving it spends nothing. */
export default function ScriptSection({ project, reload, onUnsaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorScript');
  const [save] = useMutation(SAVE_SCRIPT);
  const submit = async (input: SimulatorScriptInput) => {
    const result = await run('save', () => save({ variables: { id: project.id, input } }), t('shell.common.saved'));
    if (result) await reload();
  };
  return (
    <SectionCard title={t('simulatorStudio.generation.script')}>
      <ScriptFormBody script={project.script} busy={busy} onSubmit={submit} onUnsaved={onUnsaved} />
    </SectionCard>
  );
}
